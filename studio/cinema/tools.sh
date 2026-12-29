# What finish.py and sound.py need on a fresh Ubuntu machine.
set -e
timeout 240 sudo apt-get install -qy ffmpeg || (sudo apt-get update -q && sudo apt-get install -qy ffmpeg)
pip install -q numpy scipy opencv-python-headless pillow
mkdir -p "$FONTS"; g=https://raw.githubusercontent.com/google/fonts/main/ofl
curl -sfL "$g/notoseriftc/NotoSerifTC%5Bwght%5D.ttf" -o "$FONTS/tc.ttf"
curl -sfL "$g/cinzel/Cinzel%5Bwght%5D.ttf" -o "$FONTS/cinzel.ttf"
