"""Bundle local modules; no npm dependencies are required."""
from pathlib import Path
import re
root=Path(__file__).resolve().parent

def bundle(name):
    code=(root/name).read_text()
    def replace(match):
        return '(() => { const module = {exports:{}};\n'+bundle(match[1]+'.js')+'\nreturn module.exports; })()'
    return re.sub(r'require\("\./([^"/]+)"\)',replace,code)
(root/'main.js').write_text(bundle('plugin.js'))
