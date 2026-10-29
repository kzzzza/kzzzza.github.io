"""Install Blog Studio into an existing source vault without copying personal content."""
import argparse
from datetime import datetime
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys

ROOT=Path(__file__).resolve().parent
FILES=['manifest.json','plugin.js','core.js','backend.js','preparation.js','content.js','editors.js','preview.mjs','main.js','styles.css']
def write_json(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def defaults(hexo_root,notes_vault='Notes'):
    shell='/bin/zsh' if sys.platform=='darwin' else '/bin/bash'
    profile={'type':'integrated','name':'Blog shell','executable':shell,'args':['-l','-c','cd -- "$1" && exec "$2" -l','blog-studio',str(hexo_root),shell],'environment':[],'platforms':{'darwin':True,'linux':True,'win32':False},'pythonExecutable':sys.executable,'followTheme':True,'restoreHistory':False,'successExitCodes':['0'],'rightClickAction':'copyPaste','terminalOptions':{'documentOverride':None,'fontSize':12},'win32Backend':'conpty'}
    terminal=json.loads((ROOT/'terminal.defaults.json').read_text(encoding='utf8'))
    terminal.update({'profiles':{'blog-shell':profile},'defaultProfile':'blog-shell','newInstanceBehavior':'newHorizontalSplit','createInstanceNearExistingOnes':True,'focusOnNewInstance':True,'pinNewInstance':False,'openChangelogOnUpdate':False,'hideStatusBar':'never','interceptLogging':False})
    return {
      'amber-blog-studio':{'notesVault':notes_vault,'previewPort':4000,'openOnStartup':True,'entryFile':'_dashboard/博客索引.md'},
      'obsidian-git':{'autoSaveInterval':0,'autoPushInterval':0,'autoPullInterval':0,'autoPullOnBoot':False,'autoBackupAfterFileChange':False,'limitToVault':False,'basePath':'','disablePush':False,'refreshSourceControl':True,'showStatusBar':True},
      'terminal':terminal
    }
def install(vault,cache=None,notes_vault='Notes',dependencies=True):
    vault=Path(vault).resolve();hexo_root=vault.parent;config=vault/'.obsidian'
    if not (hexo_root/'package.json').is_file() or not (hexo_root/'_config.yml').is_file():raise ValueError('Choose the source vault directly inside a Hexo project')
    if not config.is_dir():raise ValueError('Open this folder as an Obsidian vault first')
    backup=hexo_root/'.cache/blog-studio-backups'/datetime.now().strftime('%Y%m%d-%H%M%S-%f')
    backup.mkdir(parents=True)
    for name in ['community-plugins.json','workspace.json','workspaces.json','hotkeys.json']:
        if (config/name).exists():shutil.copy2(config/name,backup/name)
    own=config/'plugins/amber-blog-studio'
    if own.exists():shutil.copytree(own,backup/'amber-blog-studio')
    own.mkdir(parents=True,exist_ok=True)
    for name in FILES:shutil.copy2(ROOT/name,own/name)
    enabled=json.loads((config/'community-plugins.json').read_text(encoding='utf8')) if (config/'community-plugins.json').exists() else []
    records=json.loads((ROOT/'plugins.lock.json').read_text(encoding='utf8'))['plugins'] if dependencies else []
    for plugin in records:
        blobs={}
        for asset in plugin['files']:
            paths=[Path(cache)/plugin['id']/plugin['version']/asset['name'],Path(cache)/plugin['id']/asset['name']] if cache else []
            data=next((p.read_bytes() for p in paths if p.is_file() and hashlib.sha256(p.read_bytes()).hexdigest()==asset['sha256']),None)
            if data is None:
                data=subprocess.check_output(['curl','--proto','=https','--proto-redir','=https','-fsSL','--connect-timeout','10','--max-time','300','-H','Accept: application/octet-stream',asset['downloadUrl']])
            if hashlib.sha256(data).hexdigest()!=asset['sha256']:raise ValueError('Upstream checksum mismatch: '+plugin['id']+'/'+asset['name'])
            blobs[asset['name']]=data
        target=config/'plugins'/plugin['id'];target.mkdir(parents=True,exist_ok=True)
        for name,data in blobs.items():
            p=target/name
            if p.exists() and p.read_bytes()!=data:raise FileExistsError('Refusing to replace modified plugin: '+str(p))
        for name,data in blobs.items():(target/name).write_bytes(data)
        (target/'UPSTREAM.txt').write_text('Source: https://github.com/'+plugin['repo']+'\nVersion: '+plugin['version']+'\nLicense: '+plugin['license']+'\nLicense details: '+plugin['licenseUrl']+'\n',encoding='utf8')
    settings=defaults(hexo_root,notes_vault)
    for id in ['amber-blog-studio']+[p['id'] for p in records]:
        data=config/'plugins'/id/'data.json'
        if not data.exists():write_json(data,settings[id])
        if id not in enabled:enabled.append(id)
    write_json(config/'community-plugins.json',enabled)
    print('Installed Blog Studio; no Git commit, push or translation was executed.')
    return enabled
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--vault',required=True,type=Path);p.add_argument('--cache',type=Path);p.add_argument('--notes-vault',default='Notes');p.add_argument('--no-dependencies',action='store_true');a=p.parse_args()
    install(a.vault,a.cache,a.notes_vault,not a.no_dependencies)
