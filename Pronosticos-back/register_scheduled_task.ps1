# Crea (o reemplaza) las tareas de Kronos para el usuario actual.
# Quitarlas: Unregister-ScheduledTask -TaskName 'Kronos - *'
$ErrorActionPreference = 'Stop'

$python = Join-Path $PSScriptRoot '.venv\Scripts\pythonw.exe'
if (-not (Test-Path $python)) { throw "No existe $python" }

$action = New-ScheduledTaskAction -Execute $python -Argument 'scheduled_update.py' -WorkingDirectory $PSScriptRoot
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Hours 1)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 45)

Register-ScheduledTask -TaskName 'Kronos - Actualizar resultados' -Action $action -Trigger $trigger `
    -Settings $settings -Description 'Sincroniza resultados y publica pronosticos nuevos cada hora.' -Force

# Cuotas: hasta 30 créditos por captura (500 al mes en el plan gratuito).
$oddsAction = New-ScheduledTaskAction -Execute $python -Argument 'scheduled_update.py --odds' -WorkingDirectory $PSScriptRoot
$oddsTrigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Tuesday, Friday -At '12:30'
Register-ScheduledTask -TaskName 'Kronos - Capturar cuotas' -Action $oddsAction -Trigger $oddsTrigger `
    -Settings $settings -Description 'Captura cuotas y sugerencias los martes y viernes.' -Force
