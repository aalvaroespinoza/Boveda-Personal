import importlib.util
import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from unittest.mock import patch


PANEL = Path(__file__).resolve().parents[1] / 'herramientas' / 'panel.py'
SPEC = importlib.util.spec_from_file_location('panel', PANEL)
panel = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(panel)


class PanelFinanceTests(unittest.TestCase):
    def test_amount_cents_accepts_argentine_decimal_formats(self):
        self.assertEqual(panel.amount_cents('1234,50'), 123450)
        self.assertEqual(panel.amount_cents('2.5'), 250)

    def test_amount_cents_rejects_invalid_or_negative_values(self):
        for value in ('', '-1', '1.234', 'abc'):
            with self.assertRaises(ValueError):
                panel.amount_cents(value)

    def test_balances_handles_income_expense_and_transfer(self):
        openings = [{'cuenta': 'A', 'saldo_centavos': '1000'}, {'cuenta': 'B', 'saldo_centavos': '200'}]
        moves = [
            {'fecha': '2026-12-01', 'tipo': 'ingreso', 'cuenta_origen': 'A', 'cuenta_destino': '', 'importe_centavos': '500'},
            {'fecha': '2026-12-02', 'tipo': 'gasto', 'cuenta_origen': 'A', 'cuenta_destino': '', 'importe_centavos': '300'},
            {'fecha': '2026-12-03', 'tipo': 'transferencia', 'cuenta_origen': 'A', 'cuenta_destino': 'B', 'importe_centavos': '400'},
        ]
        self.assertEqual(panel.balances(openings, moves), {'A': 800, 'B': 600})


class PanelAttachmentTests(unittest.TestCase):
    class Handler:
        def __init__(self):
            self.response = None

        def send(self, status, data):
            self.response = (status, data)

    def test_attachment_creates_original_and_complete_note(self):
        with TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / '02 Proyectos').mkdir(parents=True)
            handler = self.Handler()
            payload = {
                'title': 'Clase de redes', 'project': '', 'content_base64': 'iVBORw0KGgo=',
                'description': 'Modelo OSI y capas.', 'status': 'revisado',
                'origin': 'Foto del cuaderno', 'reviewed': '2026-11-27',
                'sources': 'Clase presencial\nRFC 1122', 'transcription_status': 'pendiente',
            }
            with patch.object(panel, 'ROOT', root):
                panel.Handler.attachment(handler, payload)
            status, result = handler.response
            self.assertEqual(status, 201)
            attachment = root / result['attachment']
            note = root / result['note']
            self.assertEqual(attachment.read_bytes(), b'\x89PNG\r\n\x1a\n')
            body = note.read_text(encoding='utf-8')
            self.assertIn('estado: revisado', body)
            self.assertIn('Foto del cuaderno', body)
            self.assertIn('Modelo OSI y capas.', body)
            self.assertIn('RFC 1122', body)


if __name__ == '__main__':
    unittest.main()
