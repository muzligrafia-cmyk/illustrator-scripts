#!/bin/bash
# Nest For Cuts Two - step 2 on a Mac (the Windows version is 2_RunNest.bat).
# Double-click it after running 1_ExportForNest.jsx in Illustrator.
# NestForCuts_OneClick.jsx starts it too; then it leaves a log and a
# "done" note on the Desktop for Illustrator to pick up.

cd "$(dirname "$0")" || exit 1

# Find Node: nodejs.org installer, Homebrew (Intel and Apple silicon), Volta or nvm
export PATH="/usr/local/bin:/opt/homebrew/bin:$HOME/.volta/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1

DESK="$HOME/Desktop"
IN="$DESK/nest_input.json"
OUT="$DESK/nest_result.json"
FLAG="$DESK/nest_oneclick.flag"

if [ -f "$FLAG" ]; then
  # Started by the one-click script, which is waiting for nest_done.txt
  rm -f "$FLAG"
  echo "Nest For Cuts: nesting... (Illustrator picks up the result by itself)"
  node ./nest.js "$IN" "$OUT" > "$DESK/nest_log.txt" 2>&1
  echo done > "$DESK/nest_done.txt"
  echo "Finished. You can close this window."
  exit 0
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js doesn't seem to be installed. Get it from https://nodejs.org and try again."
  echo
  read -n 1 -s -r -p "Press any key to close..."
  exit 1
fi

if ! node ./nest.js "$IN" "$OUT"; then
  echo
  echo "Something went wrong. Did you run 1_ExportForNest.jsx first?"
fi
echo
echo "Done. Now run 3_ApplyNest.jsx in Illustrator."
