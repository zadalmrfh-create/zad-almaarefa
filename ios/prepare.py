from pathlib import Path
import re
source = Path('../dashboard/meet/identity.js').read_text()
key = re.search(r'apiKey:\s*"([\w-]+)"',source)[1]
Path('App/Client.swift').write_text('let firebaseClient = "'+key+'"\n')
from subprocess import run
run(['sips','-z','1024','1024','../dashboard/meet/meet26.png','--out','App/Assets.xcassets/AppIcon.appiconset/icon.png'],check=True)
