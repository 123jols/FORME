#!/usr/bin/env bash
# bash build.sh file.py args...  Runs a pipeline script with the project's Python.
export PYTHONIOENCODING=utf8; cd "$(dirname "$0")" && exec "$HOME/.forme-blender/Scripts/python" "$@"
