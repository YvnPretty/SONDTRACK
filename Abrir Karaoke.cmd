@echo off
cd /d "%~dp0"
title Iniciando Brisa Karaoke
python -B -c "import subprocess,sys;subprocess.Popen([sys.executable,'-B','karaoke.py','--ventana'],creationflags=subprocess.CREATE_NO_WINDOW,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)"
if errorlevel 1 pause
