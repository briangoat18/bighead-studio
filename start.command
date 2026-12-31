#!/bin/bash
# Double click this file on a Mac to open the studio.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Get it free at https://nodejs.org then double click this file again."
  read -r -p "Press Enter to close."
  exit 1
fi
(sleep 1.5 && open "http://localhost:4747") &
node server.js "$@"
