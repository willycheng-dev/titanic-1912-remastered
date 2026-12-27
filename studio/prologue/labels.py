# Sets the drawing's lettering, one 64 px row each: labels.py out.pgm face.ttf
# The film uses Josefin Sans (SIL Open Font License).
import sys
from PIL import Image, ImageDraw, ImageFont

rows = [
    "882 ft 9 in   269.1 m",
    "R.M.S. TITANIC",
    "GENERAL ARRANGEMENT   PROFILE",
    "HARLAND & WOLFF  BELFAST",
    "SHIP No. 401",
]
sheet = Image.new("L", (1400, 64 * len(rows)))
pen = ImageDraw.Draw(sheet)
font = ImageFont.truetype(sys.argv[2], 46)
for row, text in enumerate(rows):
    x = 2
    for letter in text:
        pen.text((x, row * 64 + 5), letter, 255, font)
        x += pen.textlength(letter, font) + 4
sheet.save(sys.argv[1])
