# What finish.py and sound.py need on a fresh Ubuntu machine.
try() { for i in 1 2 3; do timeout 180 "$@" && return; sleep 5; done; echo "failed: $*"; exit 1; }
try sudo apt-get update -q
try sudo apt-get install -qy ffmpeg
try pip install -q numpy scipy opencv-python-headless pillow
mkdir -p "$FONTS"; g=https://raw.githubusercontent.com/google/fonts/main/ofl
try curl -sfL "$g/notoseriftc/NotoSerifTC%5Bwght%5D.ttf" -o "$FONTS/tc.ttf"
try curl -sfL "$g/cinzel/Cinzel%5Bwght%5D.ttf" -o "$FONTS/cinzel.ttf"
