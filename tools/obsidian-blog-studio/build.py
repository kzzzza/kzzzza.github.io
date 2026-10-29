"""Bundle first-party plugin modules without npm dependencies or personal settings."""
from pathlib import Path
import re
root=Path(__file__).resolve().parent
def bundle(name,stack=()):
    if name in stack:raise RuntimeError('Circular module: '+name)
    source=(root/(name+'.js')).read_text(encoding='utf8')
    def replace(match):
        body=bundle(match.group(1),stack+(name,))
        return '(() => { const module={exports:{}};\n'+body+'\nreturn module.exports; })()'
    return re.sub(r"require\(['\"]\./([a-z]+)['\"]\)",replace,source)
(root/'main.js').write_text(bundle('plugin'),encoding='utf8')
