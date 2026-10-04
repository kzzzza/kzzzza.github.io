/* Localized text stays separate from the cube model and drawing code. */
const RubikLocale = (() => {
  const strings = {
    '正转 90°':'Rotate 90°', '逆转 90°':'Rotate −90°',
    '暂停':'Pause', '继续':'Resume', '播放':'Play', '单步':'Step', '复位':'Reset',
    '转面':'Face', '魔方编号':'Sticker labels', '三维魔方':'3D cube',
    '54 个贴纸位置':'54 sticker positions', '跟踪贴纸':'Track sticker',
    '操作':'Sequence', '编号':'Labels', 'RU 与 UR':'RU vs UR', '起点 e':'Start e',
    '起点':'Start', '度量':'Metric', '播放 BFS':'Play BFS', '下一层':'Next layer',
    '回放最短解':'Play solution', '继续解路径':'Resume solution',
    '两种顺序的结果不同':'The two orders give different results',
    '同步比较操作顺序':'Compare move orders', '全部归位':'All stickers restored',
    '高亮处仍有变化':'Highlighted stickers remain displaced',
    '高亮未归位贴纸':'Displaced stickers are highlighted',
    '行：U 的次数 · 列：D 的次数':'Rows: U turns · Columns: D turns',
    '观察状态':'View state', '，复原状态':', solved state',
    '标记了 A、B、C、D 四个顶点的旋转正方形':'Rotating square with vertices A, B, C, D',
    '与圆环图同步转动的三维魔方':'3D cube turning in sync with the ring diagram',
    '54 个贴纸位置与九条圆环':'54 sticker positions on nine rings',
    '左侧操作的魔方状态':'Cube state after the left sequence',
    '右侧操作的魔方状态，高亮尚未归位的贴纸':'Cube state after the right sequence, with displaced stickers highlighted',
    '16 个魔方状态；选择节点查看对应魔方':'16 cube states; select a node to view its cube',
    '所选图节点对应的完整魔方状态':'Complete cube state of the selected graph node'
  };
  const entries=Object.entries(strings).sort((a,b)=>b[0].length-a[0].length);
  function translate(text,lang){
    if(lang!=='en')return text;
    let out=String(text)
      .replace(/第 (\d+) 层 · 已发现 (\d+) \/ 16 个状态/g,'Layer $1 · $2 / 16 states found')
      .replace(/解路径 (\d+) \/ (\d+) 步/g,'Solution path $1 / $2 moves')
      .replace(/最短 (\d+) 步：/g,'Shortest: $1 moves · ')
      .replace(/(\d+) \/ (\d+) 步/g,'$1 / $2 moves');
    for(const [zh,en]of entries)out=out.split(zh).join(en);
    return out;
  }
  let language='zh-CN';
  if(typeof window!=='undefined'){
    if(new URLSearchParams(window.location.search).get('lang')==='en')language='en';
    try{if(window.parent!==window&&window.parent.location.pathname.startsWith('/en/'))language='en';}catch(_){/* Standalone/cross-origin uses the explicit query parameter. */}
  }
  function localize(root){
    if(language!=='en')return;
    document.documentElement.lang='en';
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walker.nextNode())walker.currentNode.nodeValue=translate(walker.currentNode.nodeValue,language);
    root.querySelectorAll('[aria-label]').forEach(el=>el.setAttribute('aria-label',translate(el.getAttribute('aria-label'),language)));
  }
  return {translate,text:value=>translate(value,language),localize};
})();
if(typeof module!=='undefined')module.exports=RubikLocale;
