"""Read-only public course metadata; no login or stored credentials."""
import json, re, urllib.request
from pathlib import Path

PROJECT='https://wxgtrydzkrlimmlnvhdk.supabase.co'

def fetch_public_catalog(url):
    if url.rstrip('/') != PROJECT: raise ValueError('Unexpected project')
    config=(Path(__file__).resolve().parent.parent/'student-chat-config.js').read_text(encoding='utf-8')
    match=re.search(r"publishableKey\s*:\s*['\"](sb_publishable_[A-Za-z0-9_-]+)['\"]",config)
    if not match: raise ValueError('Browser publishable key missing')
    request=urllib.request.Request(PROJECT+'/rest/v1/rpc/learn_public_course_catalog',data=b'{}',headers={'apikey':match[1],'Content-Type':'application/json','Cache-Control':'no-cache'},method='POST')
    try:
        with urllib.request.urlopen(request,timeout=15) as response:
            result=json.load(response)
    except Exception:
        raise RuntimeError('Course list unavailable. Check internet and catalog SQL installation; then click Refresh courses.') from None
    if not isinstance(result,list): raise ValueError('Invalid course catalog response')
    codes=set()
    for c in result:
        if not isinstance(c,dict) or not all(isinstance(c.get(k),str) and c[k] for k in ('id','name','code')) or c['code'] in codes or not isinstance(c.get('sections'),list): raise ValueError('Invalid course metadata')
        codes.add(c['code'])
        for s in c['sections']:
            if not isinstance(s,dict) or s.get('course_id')!=c['id'] or not all(isinstance(s.get(k),str) and s[k] for k in ('id','name')): raise ValueError('Invalid collection metadata')
    return result
