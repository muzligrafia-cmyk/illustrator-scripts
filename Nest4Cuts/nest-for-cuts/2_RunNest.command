#!/bin/bash
cd "$(dirname "$0")"
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"
node "./nest.js" "$HOME/Desktop/nest_input.json" "$HOME/Desktop/nest_result.json" || echo "Something went wrong. Is Node.js installed? Did you run 1_ExportForNest.jsx first?"
echo
echo "Done. Now run 3_ApplyNest.jsx in Illustrator."
read -n 1 -s -r -p "Press any key to close."
