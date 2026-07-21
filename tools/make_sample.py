# -*- coding: utf-8 -*-
"""Generate the downloadable sample files for creating a new Prize-Giving event.

    py tools/make_sample.py

Writes (into samples/):
  PrizeGiving_SAMPLE.xlsx   the schema-v2 sample workbook (Instructions, Config,
                            Awards, Roster, Photos) with dummy data that
                            exercises every feature and passes QA with zero
                            errors and zero warnings
  PrizeGiving_SAMPLE.csv    the Roster sheet alone (single-file CSV path)
  PrizeGiving_SAMPLE.md     the same event as the PG-IMPORT paste-back block an
                            AI chat produces from samples/ai-workbook-prompt.txt
  ReplySlip_TEMPLATE.xlsx   the distributable per-award collection form —
                            hand one copy to each teacher-in-charge, collect
                            the filled slips, and drop them all onto the
                            starter page at once

The starter page (index.html) parses exactly these layouts via tools/derive.js.
All names below are fictional.
"""
import csv
import os

import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUTDIR = os.path.join(ROOT, 'samples')
XLSX = os.path.join(OUTDIR, 'PrizeGiving_SAMPLE.xlsx')
CSV = os.path.join(OUTDIR, 'PrizeGiving_SAMPLE.csv')
MD = os.path.join(OUTDIR, 'PrizeGiving_SAMPLE.md')
SLIP = os.path.join(OUTDIR, 'ReplySlip_TEMPLATE.xlsx')

HDR_FILL = PatternFill('solid', fgColor='1F3A5F')
HDR_FONT = Font(color='FFFFFF', bold=True)

CONFIG = [
    ('Key', 'Value', '備註 Notes'),
    ('SCHEMA_VERSION', 2, 'Do not change 請勿更改'),
    ('SCHOOL', 'Demo Secondary School 示範中學', 'School full name, shown in the console header 學校全名'),
    ('EVENT', 'Prize-giving Ceremony 2026-2027 頒獎典禮', 'Event title 活動名稱'),
    ('DATE', '16 July 2027', 'Ceremony date, free text 典禮日期'),
    ('EVENT_ID', '2627', 'Short id for the database, e.g. the school year 活動編號'),
    ('SEATS_PER_ROW', 9, 'Seats in each reserved hall row 每行座位數'),
    ('TOTAL_ROWS', 3, 'Number of reserved rows. Blank = auto 行數(留空自動)'),
    ('GATE_CODE', 'demo1234', 'Console passcode 入場密碼(可留空;真實活動請用 8 字以上)'),
]

# AwardID | Name | Group | GroupTitle | Presenter | Teachers | PhotoStrategy |
# ClassesPerPhoto | Reps | Ref (helper for the Roster dropdown; parser ignores it)
AWARDS = [
    ('編號 / AwardID', '獎項名稱 / Name', '組 / Group', '組別標題 / GroupTitle',
     '頒獎嘉賓 / Presenter', '負責老師 / Teachers', '拍照方式 / PhotoStrategy',
     '每張相班數 / ClassesPerPhoto', '上台 / Reps', 'Ref'),
    ('1', 'PTA Appreciation Award 家教會嘉許獎', '1', '1 · PTA 家教會',
     'Mr Wong Ka Chun 黃嘉俊先生', 'WKC', 'single', '', '', ''),
    ('2', 'Good Student Award 好學生獎', '2', '2 · Student Awards 學生獎項',
     'Ms Lam Mei 林美老師', 'LM', 'by-sub', '', 'personal', ''),
    ('3', 'Outstanding Academic Results 學業成績優異獎', '3', '3 · Academic 學業',
     'Principal Dr Chan 陳校長', 'CKM', 'by-form', 2, '', ''),
    ('4', 'Inter-School Basketball 學界籃球(亞軍)', '4', '4 · Sports 體育',
     'Coach Ip 葉教練', 'IP', 'batches', '', '', ''),
    ('5.1', 'Speech Festival (English) 英文朗誦節', '5', '5 · Speech & Music 朗誦及音樂',
     'Ms Lam Mei 林美老師', 'LM', 'single', '', '', ''),
    ('5.2', 'Schools Music Festival 校際音樂節', '5', '',
     'Ms Lam Mei 林美老師', 'LM', 'single', '', '', ''),
    ('S1', 'Long Service Award 長期服務獎', 'S', 'S · Staff Awards 教職員獎項',
     'Principal Dr Chan 陳校長', '', '', '', '', ''),
    ('S2', 'Full Attendance Award 全勤獎', 'S', '',
     'Mr Wong Ka Chun 黃嘉俊先生', '', '', '', '', ''),
]

# Award | Class | ClassNo | Name | EnglishName | Seat | Subcategory | Remark |
# Teacher | Order   (Rep column intentionally absent -> every winner walks)
ROSTER_HDR = ('獎項 / Award', '班別 / Class', '學號 / ClassNo', '姓名 / Name',
              '英文姓名 / EnglishName', '座位 / Seat', '組別 / Subcategory',
              '備註 / Remark', '負責老師 / Teacher', '次序 / Order')
ROSTER = [
    ROSTER_HDR,
    # 1 · PTA Appreciation (single photo)
    ('1', '1A', 3, '陳小明', 'Chan Siu Ming', 1, '', 'Cert + book coupon', 'WKC', 1),
    ('1', '2A', 5, '黃嘉欣', 'Wong Ka Yan', 2, '', 'Cert + book coupon', 'WKC', 2),
    ('1', '5A', 12, '林大偉', 'Lam Tai Wai', 3, '', 'Cert + book coupon', 'WKC', 3),
    # 2 · Good Student (one photo per Subcategory)
    ('2', '2B', 7, '陳大文', 'Chan Tai Man', 4, 'Junior 初級組', 'Trophy', 'LM', 4),
    ('2', '1B', 9, '李小龍', 'Lee Siu Lung', 5, 'Junior 初級組', 'Trophy', 'LM', 5),
    ('2', '5B', 3, '張美玲', 'Cheung Mei Ling', 6, 'Senior 高級組', 'Trophy', 'LM', 6),
    ('2', '4A', 8, '何俊傑', 'Ho Chun Kit', 7, 'Senior 高級組', 'Trophy', 'LM', 7),
    # 3 · Academic Results (photos by form, 2 classes per photo)
    ('3', '1A', 3, '陳小明', 'Chan Siu Ming', 1, '', '', 'CKM', 8),
    ('3', '1A', 15, '吳志強', 'Ng Chi Keung', 8, '', '', 'CKM', 9),
    ('3', '1B', 9, '李小龍', 'Lee Siu Lung', 5, '', '', 'CKM', 10),
    ('3', '1B', 21, '周樂兒', 'Chau Lok Yi', 9, '', '', 'CKM', 11),
    ('3', '2A', 5, '黃嘉欣', 'Wong Ka Yan', 2, '', '', 'CKM', 12),
    ('3', '2B', 7, '陳大文', 'Chan Tai Man', 4, '', '', 'CKM', 13),
    ('3', '2B', 18, '馬詠詩', 'Ma Wing Sze', 10, '', '', 'CKM', 14),
    ('3', '3A', 2, '郭子健', 'Kwok Tsz Kin', 11, '', '', 'CKM', 15),
    ('3', '3A', 30, '楊思敏', 'Yeung Sze Man', 12, '', '', 'CKM', 16),
    ('3', '3B', 11, '曾家豪', 'Tsang Ka Ho', 13, '', '', 'CKM', 17),
    # 4 · Basketball (explicit photo batches on the Photos sheet)
    ('4', '4A', 8, '何俊傑', 'Ho Chun Kit', 7, '', 'Medal', 'IP', 18),
    ('4', '4A', 6, '譚浩男', 'Tam Ho Nam', 14, '', 'Medal', 'IP', 19),
    ('4', '4A', 4, '劉俊基', 'Lau Chun Kei', 15, '', 'Medal', 'IP', 20),
    ('4', '4B', 1, '葉嘉浩', 'Yip Ka Ho', 16, '', 'Medal', 'IP', 21),
    ('4', '4B', 13, '蘇文樂', 'So Man Lok', 17, '', 'Medal', 'IP', 22),
    # 5.1 · Speech Festival
    ('5.1', '2B', 7, '陳大文', 'Chan Tai Man', 4, '', 'Champion 冠軍', 'LM', 23),
    ('5.1', '3A', 2, '郭子健', 'Kwok Tsz Kin', 11, '', '1st Runner-up 亞軍', 'LM', 24),
    ('5.1', '5B', 25, '馮曉彤', 'Fung Hiu Tung', 18, '', '2nd Runner-up 季軍', 'LM', 25),
    # 5.2 · Music Festival
    ('5.2', '1A', 28, '韓正宇', 'Hon Ching Yu', 19, '', 'Merit 優異', 'LM', 26),
    ('5.2', '1B', 5, '崔安娜', 'Chui On Na', 20, '', 'Merit 優異', 'LM', 27),
    ('5.2', '2A', 19, '潘俊宏', 'Poon Chun Wang', 21, '', 'Merit 優異', 'LM', 28),
    ('5.2', '3B', 8, '石詠芝', 'Shek Wing Chi', 22, '', 'Merit 優異', 'LM', 29),
    ('5.2', '4A', 22, '唐凱文', 'Tong Hoi Man', 23, '', 'Merit 優異', 'LM', 30),
    ('5.2', '4B', 9, '許家欣', 'Hui Ka Yan', 24, '', 'Merit 優異', 'LM', 31),
    ('5.2', '5A', 7, '洪志偉', 'Hung Chi Wai', 25, '', 'Merit 優異', 'LM', 32),
    ('5.2', '5B', 14, '莫綺雯', 'Mok Yi Man', 26, '', 'Merit 優異', 'LM', 33),
    # S1/S2 · staff awards — Class + ClassNo left BLANK = read-out recipient
    ('S1', '', '', '陳老師 Teacher Chan', '', '', '', '10 years', '', 34),
    ('S1', '', '', '李老師 Teacher Lee', '', '', '', '20 years', '', 35),
    ('S1', '', '', '何老師 Teacher Ho', '', '', '', '30 years', '', 36),
    ('S2', '', '', '張老師 Teacher Cheung', '', '', '', '', '', 37),
    ('S2', '', '', '劉老師 Teacher Lau', '', '', '', '', '', 38),
]

# Award | Photo | Class | ClassNo | Label — only for PhotoStrategy = batches
PHOTOS = [
    ('獎項 / Award', '相片 / Photo', '班別 / Class', '學號 / ClassNo', '標籤 / Label'),
    ('4', 1, '4A', 8, 'Boys A-Grade 男子甲組'),
    ('4', 1, '4A', 6, ''),
    ('4', 1, '4A', 4, ''),
    ('4', 2, '4B', 1, 'Boys B-Grade 男子乙組'),
    ('4', 2, '4B', 13, ''),
]

# (english, chinese) line pairs for the Instructions sheet
INSTRUCTIONS = [
    ('HOW TO CREATE A NEW PRIZE-GIVING EVENT', '如何建立新一屆頒獎典禮'),
    ('', ''),
    ('Open the starter page (index.html), then either:', '開啟系統首頁 (index.html),然後二選一:'),
    ('  A. press "Copy AI prompt", paste it into any AI chat, answer its', '  A. 按「複製 AI 提示」,貼入任何 AI 對話(ChatGPT/Claude/Gemini),'),
    ('     questions, and paste the AI\'s reply back into the page; or', '     回答問題後,將 AI 的回覆貼回頁面;或'),
    ('  B. fill in THIS workbook and upload it on the page.', '  B. 填好本工作簿,再於頁面上載。'),
    ('The page checks everything (QA) and then walks you through photo', '頁面會自動檢查(QA),之後引導你完成拍照分組、上台代表、'),
    ('grouping, stage representatives, seats and deployment.', '座位及部署設定。'),
    ('Keep the sheet names and header rows — only replace the data rows.', '請保留工作表名稱及標題列,只需替換資料行。'),
    ('', ''),
    ('SHEETS 工作表', ''),
    ('Config — event settings. SCHEMA_VERSION must stay 2.', 'Config — 活動設定。SCHEMA_VERSION 必須保持為 2。'),
    ('  GATE_CODE really protects the data: hosted backends refuse to send',
     '  GATE_CODE 是真正的保護:雲端後台在密碼正確前不會送出任何資料;'),
    ('  anything without it, and a local single file is encrypted with it.',
     '  單機檔案則會用它加密。真實活動請用 8 字以上的密碼。'),
    ('Awards — ONE ROW PER AWARD, top-to-bottom = ceremony order.', 'Awards — 一行一個獎項,由上至下 = 頒獎次序。'),
    ('  AwardID: any short label (1, 5.1, S1...). May be left blank.', '  AwardID:任意簡短編號(1、5.1、S1…),可留空自動編號。'),
    ('  PhotoStrategy: single = one group photo (default)', '  PhotoStrategy 拍照方式:single = 全體一張大合照(預設)'),
    ('    by-sub  = one photo per Subcategory (e.g. Junior / Senior)', '    by-sub = 每個組別(Subcategory)一張,例如初級組/高級組'),
    ('    by-form = photos by form; ClassesPerPhoto = classes per photo', '    by-form = 按級影相;ClassesPerPhoto = 每張相幾多班'),
    ('    batches = you list who is in which photo on the Photos sheet', '    batches = 自訂——喺 Photos 表逐行指定邊個影第幾張'),
    ('    You can leave this blank and plan photos on the page instead.', '    可以全部留空,上載後在頁面用介面設定。'),
    ('  Reps: blank = every winner walks; personal = winner must walk in', '  Reps 上台:留空 = 全體上台;personal = 必須本人領獎;'),
    ('    person; a number N = N representatives walk (picked on the page).', '    數字 N = 派 N 位代表上台(在頁面挑選)。'),
    ('Roster — ONE ROW PER RECIPIENT PER AWARD (the main sheet).', 'Roster — 一人一獎一行(主表)。'),
    ('  Award: pick from the dropdown, or type the AwardID or award name.', '  Award:用下拉選擇,或直接輸入獎項編號/名稱。'),
    ('  Students: fill BOTH Class and ClassNo.', '  學生:班別及學號兩欄都要填。'),
    ('  Staff / guests: leave BOTH Class and ClassNo blank —', '  教職員/嘉賓:班別及學號兩欄都留空——'),
    ('    they are read out by the MC, with no seat or attendance.', '    司儀會讀出名單,不設座位及點名。'),
    ('  Seat: reserved-seat number. Can be blank — the page can', '  Seat 座位:預留座位編號。可留空——頁面可以'),
    ('    auto-assign seats to representatives later.', '    稍後為上台代表自動排位。'),
    ('  Order: global stage sequence. Leave the whole column blank', '  Order 次序:全場次序。整欄留空 = 自動按'),
    ('    to auto-number by award order.', '    獎項次序編號。'),
    ('Photos — only for awards with PhotoStrategy = batches.', 'Photos — 只供 PhotoStrategy = batches 的獎項使用。'),
    ('', ''),
    ('HARD RULES (errors that block saving) 硬性規則(會擋住儲存)', ''),
    ('  - two different students in one seat', '  - 同一座位編配了兩個不同學生'),
    ('  - one student with two different seats', '  - 同一學生有兩個不同座位'),
    ('  - same Class+ClassNo with two different names', '  - 同一班別+學號出現兩個不同姓名'),
    ('  - only one of Class / ClassNo filled in', '  - 班別/學號只填了其中一欄'),
    ('  - an Award value that matches nothing on the Awards sheet', '  - Award 欄的值在 Awards 表找不到'),
    ('  - an unknown PhotoStrategy value', '  - PhotoStrategy 填了無效的值'),
    ('', ''),
    ('The sample rows in this workbook pass every check —', '本工作簿的示範資料通過所有檢查——'),
    ('replace them with your own data.', '請以貴校資料替換。'),
]


def md_table(rows):
    head, data = rows[0], rows[1:]
    out = ['| ' + ' | '.join(str(c) for c in head) + ' |',
           '| ' + ' | '.join('---' for _ in head) + ' |']
    for r in data:
        out.append('| ' + ' | '.join('' if c is None else str(c) for c in r) + ' |')
    return out


def make_md():
    lines = ['### PG-IMPORT v2', '', '# Config']
    for key, val, _notes in CONFIG[1:]:
        lines.append('%s: %s' % (key, val))
    # the md sample carries the parser-facing columns only (no Ref helper)
    awards_md = [AWARDS[0][:9]] + [r[:9] for r in AWARDS[1:]]
    lines += ['', '# Awards'] + md_table(awards_md)
    lines += ['', '# Roster'] + md_table(ROSTER)
    lines += ['', '# Photos'] + md_table(PHOTOS)
    return '\n'.join(lines) + '\n'


def write_sheet(ws, rows, widths=None, freeze=True):
    for row in rows:
        ws.append(list(row))
    for cell in ws[1]:
        cell.fill = HDR_FILL
        cell.font = HDR_FONT
    if widths:
        for i, w in enumerate(widths, start=1):
            ws.column_dimensions[openpyxl.utils.get_column_letter(i)].width = w
    if freeze:
        ws.freeze_panes = 'A2'


def main():
    os.makedirs(OUTDIR, exist_ok=True)

    # ---------------- sample workbook ----------------
    wb = openpyxl.Workbook()

    ws = wb.active
    ws.title = 'Instructions'
    for en, zh in INSTRUCTIONS:
        # Chinese-first: 中文 in column A, English in column B
        ws.append([zh or en, en if zh else ''])
    ws['A1'].font = Font(bold=True, size=14)
    ws['B1'].font = Font(bold=True, size=14)
    ws.column_dimensions['A'].width = 56
    ws.column_dimensions['B'].width = 68

    write_sheet(wb.create_sheet('Config'), CONFIG, [18, 40, 52])

    ws_a = wb.create_sheet('Awards')
    # fill the Ref helper column ("id — name") used by the Roster dropdown
    awards_rows = [AWARDS[0]] + [
        r[:9] + ('%s — %s' % (r[0], r[1]),) for r in AWARDS[1:]
    ]
    write_sheet(ws_a, awards_rows, [12, 40, 8, 26, 26, 14, 16, 12, 10, 44])
    dv_strat = DataValidation(type='list', formula1='"single,by-sub,by-form,batches"',
                              allow_blank=True, showErrorMessage=False)
    ws_a.add_data_validation(dv_strat)
    dv_strat.add('G2:G200')
    dv_reps = DataValidation(type='list', formula1='"all,personal"',
                             allow_blank=True, showErrorMessage=False)
    ws_a.add_data_validation(dv_reps)
    dv_reps.add('I2:I200')

    ws_r = wb.create_sheet('Roster')
    write_sheet(ws_r, ROSTER, [10, 10, 10, 18, 18, 8, 16, 18, 12, 8])
    dv_award = DataValidation(type='list', formula1='Awards!$J$2:$J$200',
                              allow_blank=True, showErrorMessage=False)
    ws_r.add_data_validation(dv_award)
    dv_award.add('A2:A1000')

    write_sheet(wb.create_sheet('Photos'), PHOTOS, [10, 10, 10, 10, 24])

    wb.save(XLSX)

    # ---------------- roster-only CSV ----------------
    with open(CSV, 'w', newline='', encoding='utf-8-sig') as f:
        csv.writer(f).writerows(ROSTER)

    # ---------------- PG-IMPORT markdown sample ----------------
    with open(MD, 'w', encoding='utf-8') as f:
        f.write(make_md())

    # ---------------- reply-slip template ----------------
    slip = openpyxl.Workbook()
    ws_s = slip.active
    ws_s.title = 'Reply Slip'
    ws_s.append(['Prize-Giving Ceremony — Award Winners Reply Slip 頒獎典禮得獎名單回條'])
    ws_s.append([])
    ws_s.append(['Name of the Prize 獎項名稱:', ''])
    ws_s.append(['Teacher-in-charge 負責老師:', ''])
    ws_s.append([])
    ws_s.append(['班別 Class', '學號 Class No.', '姓名 Name', '英文姓名 English Name', '備註 Remarks'])
    ws_s.append(['Example 例: 1A', 12, '陳大文', 'Chan Tai Man', 'Champion 冠軍'])
    for _ in range(20):
        ws_s.append(['', '', '', '', ''])
    ws_s['A1'].font = Font(bold=True, size=13)
    ws_s.merge_cells('A1:E1')
    for cell in ws_s[6]:
        cell.fill = HDR_FILL
        cell.font = HDR_FONT
    for cell in ws_s[7]:
        cell.font = Font(italic=True, color='888888')
    ws_s['A3'].font = Font(bold=True)
    ws_s['A4'].font = Font(bold=True)
    for col, w in zip('ABCDE', [16, 12, 18, 22, 22]):
        ws_s.column_dimensions[col].width = w
    ws_s['B3'].fill = PatternFill('solid', fgColor='FFF3CD')
    ws_s['B4'].fill = PatternFill('solid', fgColor='FFF3CD')
    ws_s.column_dimensions['B'].width = 30
    slip.save(SLIP)

    print('Wrote', XLSX)
    print('Wrote', CSV)
    print('Wrote', MD)
    print('Wrote', SLIP)


if __name__ == '__main__':
    main()
