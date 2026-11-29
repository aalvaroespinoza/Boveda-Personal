from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import Mock, patch

from requests.exceptions import ConnectTimeout

from herramientas import calendar_sync as calendar
from herramientas.panel import Handler


class CalendarSyncTest(TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        folder = Path(temporary.name)
        outbox = patch.object(calendar, 'OUTBOX', folder / 'outbox')
        token = patch.object(calendar, 'TOKEN', folder / 'test-token.json')
        outbox.start()
        token.start()
        self.addCleanup(outbox.stop)
        self.addCleanup(token.stop)
        self.event_id = 'a' * 32
        self.data = {'id': self.event_id, 'title': 'Evento aislado', 'date': '2026-11-27'}

    def test_all_day_has_exclusive_end(self):
        saved = calendar.enqueue(self.data)
        self.assertEqual(saved['payload']['start'], {'date': '2026-11-27'})
        self.assertEqual(saved['payload']['end'], {'date': '2026-11-28'})
        self.assertEqual(calendar.overview()['events'][0]['status'], 'pending')

    def test_time_zone_and_color_survive_midnight(self):
        saved = calendar.enqueue({**self.data, 'time': '23:30', 'minutes': 60, 'color': 'Proyectos'})
        self.assertEqual(saved['payload']['end']['dateTime'], '2026-11-28T00:30:00')
        self.assertEqual(saved['payload']['start']['timeZone'], 'America/Argentina/Buenos_Aires')
        self.assertEqual(saved['payload']['colorId'], '3')

    def test_invalid_dates_and_hours_do_not_enqueue(self):
        for fields in ({'date': '2026-02-30'}, {'time': '24:00'}, {'time': '10:00', 'minutes': True}):
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                calendar.enqueue({**self.data, **fields})
        self.assertFalse(calendar.OUTBOX.exists())

    def test_replaying_form_reuses_the_intent(self):
        original = calendar.enqueue(self.data)
        self.assertEqual(calendar.enqueue(self.data), original)
        with self.assertRaises(ValueError):
            calendar.enqueue({**self.data, 'title': 'Una intención diferente'})
        self.assertEqual(len(calendar.overview()['events']), 1)

    def test_google_conflict_recovers_original_instead_of_second_insert(self):
        payload = calendar.enqueue(self.data)['payload']
        session = Mock()
        session.post.return_value.status_code = 409
        session.get.return_value.json.return_value = {'id': self.event_id}
        self.assertEqual(calendar.send_event(session, payload)['id'], self.event_id)
        self.assertEqual(session.post.call_count, 1)
        self.assertEqual(session.get.call_args.args[0], calendar.ENDPOINT + '/' + self.event_id)
        self.assertIn('/primary/', session.post.call_args.args[0])

    def test_worker_retries_timeout_and_keeps_status(self):
        calendar.enqueue(self.data)
        calendar.TOKEN.touch()
        session = Mock()
        session.post.side_effect = ConnectTimeout
        session_context = Mock()
        session_context.__enter__ = Mock(return_value=session)
        session_context.__exit__ = Mock(return_value=False)
        with patch.object(calendar.Credentials, 'from_authorized_user_file'), \
             patch.object(calendar, 'AuthorizedSession', return_value=session_context):
            calendar.publish_pending()
            calendar.publish_pending()
        self.assertEqual(session.post.call_count, 1)
        self.assertEqual(calendar.overview()['events'][0]['status'], 'error')

    def test_panel_post_queues_then_worker_confirms(self):
        handler = object.__new__(Handler)
        handler.path = '/api/calendar/events'
        body = json.dumps(self.data).encode()
        handler.rfile = BytesIO(body)
        handler.headers = {'Host': '127.0.0.1:4320', 'Content-Length': str(len(body))}
        handler.send = Mock()
        handler.do_POST()
        self.assertEqual(handler.send.call_args.args[0], 202)
        self.assertEqual(handler.send.call_args.args[1]['status'], 'pending')
        calendar.TOKEN.touch()
        with patch.object(calendar.Credentials, 'from_authorized_user_file'), \
             patch.object(calendar, 'AuthorizedSession'), \
             patch.object(calendar, 'send_event', return_value={'id': self.event_id}) as send:
            calendar.publish_pending()
            calendar.publish_pending()
        self.assertEqual(send.call_count, 1)
        self.assertEqual(calendar.overview()['events'][0]['status'], 'synced')

    def test_oauth_rejects_a_different_state_and_consumes_valid_state(self):
        flow = Mock()
        with patch.object(calendar, 'authorization', ('known', flow, calendar.monotonic() + 30)):
            self.assertFalse(calendar.finish_authorization('wrong', 'some-code'))
            self.assertFalse(calendar.finish_authorization('known', ''))
            self.assertIsNone(calendar.authorization)
        flow.fetch_token.assert_not_called()
