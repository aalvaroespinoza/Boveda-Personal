import importlib.util
import json
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch


MODULE = Path(__file__).resolve().parents[1] / 'herramientas' / 'second_brain.py'
SPEC = importlib.util.spec_from_file_location('second_brain', MODULE)
second_brain = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(second_brain)


class SecondBrainTests(unittest.TestCase):
    def test_creates_proposal_for_overdue_task_with_evidence(self):
        with TemporaryDirectory() as temporary:
            result = second_brain.run(Path(temporary), [], [{
                'title': 'Renovar dominio', 'due': '2026-11-20', 'status': 'pendiente',
                'path': '06 Tareas/dominio.md'
            }], today=date(2026, 11, 28))
        self.assertEqual(result['generated'], 1)
        proposal = result['proposals'][0]
        self.assertEqual(proposal['priority'], 'alta')
        self.assertEqual(proposal['evidence'][0]['path'], '06 Tareas/dominio.md')

    def test_discarded_proposal_is_not_reactivated_by_same_evidence(self):
        with TemporaryDirectory() as temporary:
            root = Path(temporary)
            first = second_brain.run(root, [], [{'title': 'Vencida', 'due': '2026-11-20', 'status': 'pendiente', 'path': '06 Tareas/a.md'}], date(2026, 11, 28))
            second_brain.update(root, first['proposals'][0]['id'], 'descartada')
            result = second_brain.run(root, [], [{'title': 'Vencida', 'due': '2026-11-20', 'status': 'pendiente', 'path': '06 Tareas/a.md'}], date(2026, 11, 28))
        self.assertEqual(result['proposals'], [])

    def test_research_request_is_recorded_without_claiming_execution(self):
        with TemporaryDirectory() as temporary:
            root = Path(temporary)
            request = second_brain.request_research(root, 'Cambios de herramienta',
                                                    'Verificar cambios relevantes antes de decidir.')
            overview = second_brain.overview(root)
        self.assertEqual(request['state'], 'investigacion_pendiente')
        self.assertIn('espera', request['execution_note'])
        self.assertEqual(overview['proposals'][0]['id'], request['id'])

    def test_chat_uses_raw_non_thinking_prompt_and_keeps_final_answer(self):
        class Response:
            def read(self):
                return b'{"response":"razonamiento </think> Respuesta final."}'

            def __enter__(self):
                return self

            def __exit__(self, *_):
                return False

        with TemporaryDirectory() as temporary, \
             patch.object(second_brain, 'model_status', return_value={'available': True, 'models': ['qwen3:4b']}), \
             patch.object(second_brain, 'urlopen', return_value=Response()) as opened:
            result = second_brain.chat(Path(temporary), '', '¿Qué sigue?', general=True)
        request = opened.call_args.args[0]
        payload = json.loads(request.data.decode('utf-8'))
        self.assertTrue(payload['raw'])
        self.assertIn('/no_think', payload['prompt'])
        self.assertEqual(result['reply'], 'Respuesta final.')


if __name__ == '__main__':
    unittest.main()
