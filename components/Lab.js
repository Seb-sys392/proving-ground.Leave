'use client';
import SimHost from './SimHost';
import { LAB_CSS, LAB_HTML } from '@/lib/sim/labMarkup';
// the lab page's own styles assume it owns <body>; keep the site bar readable on top
const FIX = `.nav{background:rgba(13,15,17,.92)!important}.nav .brand{color:#eef1f3!important}.nav a.l{color:#9aa4ad}.nav a.l[aria-current=page]{color:#eef1f3}footer{display:none}`;
export default function Lab() { return <SimHost kind="lab" css={LAB_CSS + FIX} html={LAB_HTML} />; }
