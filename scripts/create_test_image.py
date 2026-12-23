from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
out = root / 'data' / 'test-problem.png'
out.parent.mkdir(parents=True, exist_ok=True)
image = Image.new('RGB', (1400, 1080), '#ffffff')
draw = ImageDraw.Draw(image)
font_path = r'C:\Windows\Fonts\msyh.ttc'
bold_path = r'C:\Windows\Fonts\msyhbd.ttc'
title = ImageFont.truetype(bold_path, 44)
heading = ImageFont.truetype(bold_path, 28)
body = ImageFont.truetype(font_path, 27)
mono = ImageFont.truetype(r'C:\Windows\Fonts\consola.ttf', 27)

draw.text((70, 45), '整数求和', font=title, fill='#111111')
draw.text((70, 115), 'Time limit: 1000 ms    Memory limit: 256 MB', font=body, fill='#333333')
y = 190
for header, lines in [
    ('题目描述', ['给定两个整数 a 和 b，请输出它们的和。']),
    ('输入格式', ['一行两个整数 a、b，使用空格分隔。']),
    ('输出格式', ['输出一个整数，表示 a + b 的值。']),
    ('数据范围', ['-100 ≤ a, b ≤ 100']),
]:
    draw.text((70, y), header, font=heading, fill='#111111')
    y += 48
    for line in lines:
        draw.text((85, y), line, font=body, fill='#222222')
        y += 45
    y += 24

draw.text((70, y), '样例输入', font=heading, fill='#111111')
y += 50
draw.rectangle((70, y, 1320, y + 65), fill='#f2f2f2')
draw.text((88, y + 13), '2 3', font=mono, fill='#111111')
y += 100
draw.text((70, y), '样例输出', font=heading, fill='#111111')
y += 50
draw.rectangle((70, y, 1320, y + 65), fill='#f2f2f2')
draw.text((88, y + 13), '5', font=mono, fill='#111111')
image.save(out)
print(out)
