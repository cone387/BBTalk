import html
import json
import os
import re
from pathlib import Path

from fastapi import APIRouter
from fastapi.responses import HTMLResponse, Response

from core.public_config import public_config
from schemas.responses import HealthOutput

router = APIRouter()

MIIT_BEIAN_URL = 'https://beian.miit.gov.cn/'
_FOOTER_END_RE = re.compile(r'([ \t]*</div>\r?\n[ \t]*</div>\r?\n</body>)')


def _render_static_page(template_name: str) -> str:
    content = (Path(__file__).parents[2] / 'templates' / template_name).read_text(encoding='utf8')
    site_icp = os.getenv('VITE_SITE_ICP', '').strip()
    if not site_icp:
        return content
    escaped = html.escape(site_icp, quote=True)
    icp_block = (
        f'            <p style="margin-top: 6px;">'
        f'<a href="{MIIT_BEIAN_URL}" target="_blank" rel="noopener noreferrer" '
        f'style="color: inherit;">{escaped}</a></p>\n'
    )
    return _FOOTER_END_RE.sub(lambda match: f'{icp_block}{match.group(1)}', content, count=1)


@router.get('/api/public-config', include_in_schema=False)
def browser_config():
    payload = json.dumps(public_config(), ensure_ascii=True).replace('<', '\\u003c')
    return Response(
        'window.__BBTALK_CONFIG__ = ' + payload + ';',
        media_type='application/javascript',
        headers={'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'},
    )


@router.get('/healthz', tags=['System'], response_model=HealthOutput)
def health():
    return {'status': 'ok'}


@router.get('/privacy-policy/', response_class=HTMLResponse, include_in_schema=False)
def privacy():
    return _render_static_page('privacy_policy_view.html')


@router.get('/terms/', response_class=HTMLResponse, include_in_schema=False)
def terms():
    return _render_static_page('terms_view.html')


@router.get('/support/', response_class=HTMLResponse, include_in_schema=False)
def support():
    return _render_static_page('support_view.html')
