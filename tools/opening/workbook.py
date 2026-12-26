"""Makes the empty workbook for the starting records. The columns come from convert.js, so that the workbook and the page always agree.
Use: python3 tools/opening/workbook.py output.xlsx   (needs openpyxl and node)"""
import json
import os
import subprocess
import sys

from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = json.loads(subprocess.check_output(['node', '-e', '''
const O = require('./convert.js'), D = require('../../shared/dictionary.js');
console.log(JSON.stringify(O.ORDER.map(n => [n, O.SHEETS[n].cols.map(c => ({ head: c[0], type: c[1] ? D.field(O.SHEETS[n].table, c[1]).type : '', ...(c[2] || {}) }))])));'''], cwd=HERE))
WHAT = {
    'Contractors': 'One line for each agency that works on the site now.',
    'Work orders': 'One line for each work order that is still open.',
    'Trade rates': 'The agreed rate of each trade in each work order.',
    'Workers': 'Everyone who works on the site now: monthly, daily and contract. Workers who have left are not entered.',
    'Certificates': 'Police, medical, safety and trade papers. HR confirms each one in the portal after reading the paper.',
    'Contractor advances': 'Only advances that are not fully recovered. Write what is still open today.',
    'Muster': 'Optional. The days of the last finished month, for the comparison with the wages that were paid. P present, A absent, HD half day, WO weekly off, PH paid holiday, L leave.',
    'Overtime hours': 'Optional. The overtime of the same month, in hours, in steps of 0.5.',
    'Daily advances': 'Optional. Cash given to daily workers in the same month, on the day on which it was given.',
}
DARK, NEED, FREE, NOTE = 'FF003B47', 'FFB45309', 'FF003B47', 'FFF1F5F9'
ROWS = 500

wb = Workbook()
ws = wb.active
ws.title = 'Read me'
ws.column_dimensions['A'].width = 26
ws.column_dimensions['B'].width = 100
lines = [
    ('BALSONS starting records for LIVE', None),
    ('What this is', 'The workers and contractors that the HR Portal must know on the first day. You fill it once. It is loaded in one step and nobody types it again.'),
    ('Private', 'This workbook holds Aadhaar, PAN and bank numbers. Keep it on the office PC. Do not send it by WhatsApp or e-mail, and do not send it to Claude.'),
    ('How to fill it', 'One line for each person, agency or work order. Orange headings must be filled. Leave a cell empty when you do not know the value. Do not change the headings or the names of the sheets.'),
    ('Dates', 'Type the day first, such as 05-01-2027.'),
    ('Employee ID', 'If a worker already has a BALSONS card, type the ID from the card, so that the old card number stays. Otherwise leave it empty, and the worker gets the next number.'),
    ('Second person', 'Another person compares each line with the papers and writes the name in the last column, Checked by. If nobody else is there, do it yourself on another day, bank accounts first. The computer does not read that column.'),
    ('Then', 'Open BALSONS_Make_HR_file.html on the same PC and choose this workbook. It names every mistake with its sheet and row. When nothing is wrong, it saves one file for the HR Portal.'),
    ('Not in this workbook', 'The stock of the Store. Every item starts with stock 0 in LIVE, and Store adds the real stock in the portal, one item after the other. The list of items is loaded from its own file. Tools that are out with workers, and returnable challans that are still open, are entered in the Store and Gate Portals on the first day.'),
    ('', None),
    ('Sheet', 'What to enter'),
]
for a, b in lines + list(WHAT.items()):
    ws.append([a, b])
for row in ws.iter_rows():
    for c in row:
        c.alignment = Alignment(wrap_text=True, vertical='top')
    row[0].font = Font(bold=True)
ws['A1'].font = Font(bold=True, size=16, color=DARK)
ws['A1'].alignment = Alignment(wrap_text=False)

for name, cols in SPEC:
    s = wb.create_sheet(name)
    grid = [c['head'] for c in cols].count('31') == 1
    for i, c in enumerate(cols + [{'head': 'Checked by', 'type': 's'}], 1):
        letter, cell = get_column_letter(i), s.cell(1, i, c['head'] + (' *' if c.get('need') else ''))
        cell.font = Font(bold=True, color='FFFFFFFF')
        cell.fill = PatternFill('solid', fgColor=NEED if c.get('need') else FREE)
        cell.alignment = Alignment(wrap_text=True, vertical='center')
        if c.get('note'):
            cell.comment = Comment(c['note'], 'BALSONS', width=280, height=90)
        s.column_dimensions[letter].width = 5 if c['head'].isdigit() else max(14, min(30, len(c['head']) + 4))
        kind = c['type']
        fmt = {'d': 'DD-MM-YYYY', 'm': '#,##0.00', 'q': 'General', 'n': 'General'}.get(kind, 'General' if c['head'] == 'Opening balance' or c['head'].isdigit() else '@')
        for r in range(2, ROWS + 2):
            s.cell(r, i).number_format = fmt
        if c.get('list'):
            v = DataValidation(type='list', formula1='"' + ','.join(c['list']) + '"', allow_blank=True, showErrorMessage=True, error='Choose a word from the list.')
            if len(v.formula1) < 256 and not any(',' in w for w in c['list']):
                s.add_data_validation(v)
                v.add(f'{letter}2:{letter}{ROWS + 1}')
    s.row_dimensions[1].height = 34
    s.freeze_panes = 'C2' if grid else ('D2' if name == 'Workers' else 'B2')
for s in wb:
    s.page_setup.orientation = 'landscape'
    s.page_setup.paperSize = 9
    s.page_setup.fitToWidth, s.page_setup.fitToHeight = 1, 0
    s.sheet_properties.pageSetUpPr.fitToPage = True
wb.save(sys.argv[1])
print(sys.argv[1], [n for n, _ in SPEC])
