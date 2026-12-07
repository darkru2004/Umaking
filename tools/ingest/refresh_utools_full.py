#!/usr/bin/env python3
"""Acquire original public U-tools HTML, not its white-common mirror.
A candidate capture is never certified complete by an HTTP success alone.
Compatible with the local capture format of PR #16.
"""
import argparse, datetime, hashlib, json, os, pathlib, re, time, urllib.request
from html.parser import HTMLParser

HOST = 'https://xn--gck1f423k.xn--1bvt37a.tools'
COURSES = {'10105': ('札幌', 2600), '10807': ('京都', 2000)}
STYLES = {'runner': '逃げ', 'leader': '先行', 'betweener': '差し', 'chaser': '追込'}
MARKER = re.compile(r'\[\s*バ\s*/\s*Pt\s*\]')
SKIP = {'script','style','template','noscript','svg'}
class TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skipped = []
        self.title_open = False
        self.body_open = False
        self.title = []
        self.lines = []
    def handle_starttag(self, tag, attrs):
        if self.skipped:
            if tag in SKIP: self.skipped.append(tag)
            return
        if tag in SKIP: self.skipped.append(tag)
        elif tag == 'title': self.title_open = True
        elif tag == 'body': self.body_open = True
    def handle_endtag(self, tag):
        if self.skipped:
            if tag == self.skipped[-1]: self.skipped.pop()
            return
        if tag == 'title': self.title_open = False
        if tag == 'body': self.body_open = False
    def handle_data(self, data):
        if self.skipped: return
        if self.title_open: self.title.append(data)
        if self.body_open and data.strip(): self.lines.append(data.strip())

def extract(html, course, style, url, timestamp):
    p=TextExtractor()
    p.feed(html)
    title=''.join(p.title).strip()
    body='\n'.join(p.lines)
    count=len(MARKER.findall(body))
    name,distance=COURSES[course]
    if name not in title or str(distance) not in title or STYLES[style] not in title:
        raise ValueError('page identity/title mismatch: '+url)
    if not count: raise ValueError('no rendered metric markers; browser capture required: '+url)
    return dict(sourceUrl=url, courseId=course, style=style, retrievedAt=timestamp,
                title=title, bodyText=body, html=html, markerCount=count,
                captureMethod='local-http-html-text-nodes')

def utc(): return datetime.datetime.now(datetime.timezone.utc).isoformat()
def atomic(path,data):
    temp=path.with_name(path.name+'.'+str(os.getpid())+'.tmp')
    with temp.open('xb') as f: f.write(data)
    os.replace(temp,path)

def main():
    a=argparse.ArgumentParser()
    a.add_argument('private_cache',type=pathlib.Path)
    args=a.parse_args()
    out=args.private_cache.resolve()
    if any((p/'.git').exists() for p in (out,*out.parents)):
        a.error('private cache outside Git repository required')
    out.mkdir(parents=True,exist_ok=True)
    pages=[]
    for course in COURSES:
        for style in STYLES:
            url=HOST+'/race/courses/'+course+'/effects/'+style
            req=urllib.request.Request(url,headers={'User-Agent':'UMAKING-local-reference-refresh/1.0','Accept':'text/html'})
            with urllib.request.urlopen(req,timeout=30) as res:
                if res.geturl()!=url: raise ValueError('unexpected redirect')
                if res.headers.get_content_type()!='text/html': raise ValueError('not HTML')
                raw=res.read(8_000_001)
                if len(raw)>8_000_000: raise ValueError('oversized response')
                html=raw.decode(res.headers.get_content_charset() or 'utf-8',errors='strict')
            pages.append(extract(html,course,style,url,utc()))
            time.sleep(1)
    payload=dict(schema='utools-local-capture/1',pages=pages,errors=[],createdAt=utc(),
                 fullRankedCoverageVerified=False, note='Unreviewed HTML capture; compare row counts against visible source before accepting completeness.')
    data=(json.dumps(payload,ensure_ascii=False)+'\n').encode()
    stamp=hashlib.sha256(data).hexdigest()
    atomic(out/('candidate-'+stamp+'.json'),data)
    atomic(out/'latest-candidate.json',data)
    print(json.dumps({'candidate':stamp,'pages':len(pages),'markers':sum(x['markerCount'] for x in pages),'fullRankedCoverageVerified':False},ensure_ascii=False))

if __name__=='__main__': main()
