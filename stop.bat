@echo off
chcp 65001 >nul
echo Stopping Intelligenter...
docker-compose down
echo Services stopped!
pause