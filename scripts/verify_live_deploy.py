import sys
import urllib.request
import re

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

req = urllib.request.Request('https://kinhthanhlogos.vercel.app/', headers={'User-Agent': 'Mozilla/5.0'})
html = urllib.request.urlopen(req).read().decode('utf-8')

print('Title:', re.search(r'<title>(.*?)</title>', html).group(1))
print('Critical Inline CSS present:', 'Critical Inline CSS' in html)
print('Non-blocking components.css preload:', 'rel="preload" href="css/components.css' in html)
print('Lazy loaded AdSense script:', '_adsenseLoaded' in html)
print('Static <a> missing href count:', len(re.findall(r'<a\b(?![^>]*\bhref=)[^>]*>', html)))

req_js = urllib.request.Request('https://kinhthanhlogos.vercel.app/js/app.js', headers={'User-Agent': 'Mozilla/5.0'})
js = urllib.request.urlopen(req_js).read().decode('utf-8')
print('Dynamic devotion-passage-link with href:', 'class="devotion-passage-link" href="#bible/' in js)
