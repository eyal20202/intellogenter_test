@echo off
chcp 65001 >nul
echo WARNING: This will delete all data!
set /p confirm="Continue? (y/n): "
if /i not "%confirm%"=="y" exit /b

echo Cleaning...
docker-compose down -v
docker system prune -f
echo Clean complete!
pause