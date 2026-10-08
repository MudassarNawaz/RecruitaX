"""Inspect generated PDFs for clipping, lost transcripts and private rubric leaks."""
from pathlib import Path
import fitz

root = Path(__file__).resolve().parents[1] / '.artifacts' / 'reports'
for filename in sorted(root.glob('*.pdf')):
    with fitz.open(filename) as document:
        text = '\n'.join(page.get_text() for page in document)
        for index, page in enumerate(document):
            spans = [span for block in page.get_text('dict')['blocks'] if 'lines' in block
                     for line in block['lines'] for span in line['spans'] if span['text'].strip()]
            for span in spans:
                x0, y0, x1, y1 = span['bbox']
                assert x0 >= 40 and x1 <= page.rect.width - 40, (filename.name, index, 'horizontal clipping', span)
                assert y0 >= 20 and y1 <= page.rect.height - 25, (filename.name, index, 'vertical clipping', span)
            assert f'Page {index + 1} / {len(document)}' in page.get_text(), (filename.name, 'missing page number')
        if filename.name in ['candidate-report.pdf', 'long-candidate.pdf']:
            assert 'PRIVATE_RUBRIC_MARKER' not in text, 'Candidate report exposed private rubric'
        if filename.name == 'hr-report.pdf':
            assert 'PRIVATE_RUBRIC_MARKER' in text
        if filename.name == 'long-candidate.pdf':
            assert 'SUMMARY_END' in text
            for index in range(1, 8):
                assert f'ANSWER_{index}_START' in text and f'ANSWER_{index}_END' in text
            assert len(document) >= 5
        if filename.name == 'candidates-summary.pdf':
            assert 'Candidate 85' in text
            for page in list(document)[1:]:
                assert 'Candidate' in page.get_text() and 'Role rank' in page.get_text(), 'Missing repeated table heading'
        if filename.name in ['candidate-report.pdf', 'hr-report.pdf', 'candidates-summary.pdf', 'long-candidate.pdf']:
            document[0].get_pixmap(matrix=fitz.Matrix(1.3, 1.3)).save(root / (filename.stem + '.png'))
        print(f'PASS {filename.name}: {len(document)} pages; all text inside margins')
