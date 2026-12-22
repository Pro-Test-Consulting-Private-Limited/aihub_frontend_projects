/**
 * Styles for workspace pages, using the same variables, fonts and aihub-* classes as the Projects page,
 * with the existing dark theme surfaces.
 */
export const WORKSPACE_STYLES = `
.aihub-root{
  --purple:var(--primary,#8664F2); --purple2:var(--accent,#A05DFF); --blue-accent:#3860C7;
  --ink:#000C26; --tint:#F2EBFB; --line:#E6E1F5; --gray:#6B7280;
  --green:#1FA971; --orange:#E1962E; --white:#fff; --red:#DC3545;
  font-family:'Poppins',sans-serif; color:var(--ink);
}
.dark .aihub-root{ --ink:#ededed; --tint:#1f1a33; --line:#2a2a2a; --gray:#9ca3af; --white:#141414; }
.aihub-root h1,.aihub-root h2,.aihub-root h3{font-family:'DM Sans',sans-serif;}
.aihub-main{max-width:1040px; margin-top:20px;}
.aihub-crumb{font-size:12px; color:var(--gray); margin-bottom:6px;}
.aihub-crumb b{color:var(--purple);}
.aihub-topbar{display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:20px; gap:12px; flex-wrap:wrap;}
.aihub-pagetitle{font-size:22px; font-weight:700; margin:0;}
.aihub-subtitle{font-size:13px; color:var(--gray); margin-top:4px;}
.aihub-card{background:var(--white); border:1px solid var(--line); border-radius:14px; padding:24px 28px; box-shadow:0 1px 2px rgba(0,12,38,.03); margin-bottom:20px;}
.aihub-card h3{font-size:15px; margin:0 0 4px;}
.aihub-card .hint{font-size:12px; color:var(--gray); margin-bottom:16px;}
.aihub-card label,.aihub-label{display:block; font-size:12.5px; font-weight:600; margin-bottom:6px;}
.aihub-field{margin-bottom:16px;}
.aihub-root input[type=text],.aihub-root input[type=email],.aihub-root input[type=password],.aihub-root input[type=url],.aihub-root input[type=number],.aihub-root input[type=search],.aihub-root input[type=color],.aihub-root select,.aihub-root textarea{
  width:100%; padding:9px 12px; border:1px solid var(--line); border-radius:8px; font-size:13px;
  font-family:'Poppins',sans-serif; color:var(--ink); background:#FDFCFF;
}
.dark .aihub-root input,.dark .aihub-root select,.dark .aihub-root textarea{background:#0a0a0a;}
.aihub-root input:focus,.aihub-root select:focus,.aihub-root textarea:focus{outline:none; border-color:var(--purple); box-shadow:0 0 0 3px var(--tint);}
.aihub-root input[type=color]{width:56px; padding:3px; height:36px;}
.aihub-helper{font-size:11px; color:var(--gray); margin-top:4px;}
.aihub-btn{padding:9px 18px; border-radius:8px; font-size:12.5px; font-weight:600; cursor:pointer; border:none; display:inline-flex; align-items:center; gap:6px; text-decoration:none;}
.aihub-btn.ghost{background:var(--white); border:1.5px solid var(--line); color:var(--ink);}
.aihub-btn.outline{background:var(--white); border:1.5px solid var(--purple); color:var(--purple);}
.aihub-btn.primary{background:linear-gradient(135deg,var(--purple),var(--purple2)); color:#fff;}
.aihub-btn.danger{background:#fff; border:1px solid var(--red); color:var(--red);}
.aihub-btn:disabled{opacity:.4; cursor:default;}
.aihub-btn.small{padding:5px 12px; font-size:11.5px;}
.aihub-actions{display:flex; gap:10px; flex-wrap:wrap; align-items:center;}
.aihub-table{width:100%; border-collapse:collapse; font-size:13px;}
.aihub-table th{text-align:left; font-size:11.5px; color:var(--gray); font-weight:600; padding:8px 10px; border-bottom:1px solid var(--line);}
.aihub-table td{padding:10px; border-bottom:1px solid var(--line); vertical-align:middle;}
.aihub-table-wrap{overflow-x:auto;}
.aihub-badge{font-size:11px; font-weight:600; padding:4px 10px; border-radius:20px; display:inline-block;}
.aihub-badge.domain{background:var(--tint); color:var(--purple);}
.aihub-badge.status{background:#EAFBF3; color:#12724E;}
.aihub-badge.warn{background:#FFF4E5; color:#9A5B00;}
.aihub-badge.fail{background:#FDECEC; color:#B42318;}
.aihub-badge.muted{background:var(--line); color:var(--gray);}
.aihub-tabs{display:flex; gap:8px; flex-wrap:wrap; margin-bottom:20px;}
.aihub-tab{padding:8px 14px; border-radius:8px; font-size:12.5px; font-weight:600; border:1px solid var(--line); color:#444; background:var(--white); text-decoration:none;}
.dark .aihub-tab{color:#ededed;}
.aihub-tab.active{background:var(--purple); border-color:var(--purple); color:#fff;}
.aihub-grid{display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:16px;}
.aihub-option{border:1.5px solid var(--line); border-radius:10px; padding:14px; cursor:pointer;}
.aihub-option.selected{border-color:var(--purple); background:var(--tint);}
.aihub-check{display:flex; align-items:center; gap:8px; font-size:13px; padding:4px 0;}
.aihub-error{color:var(--red); font-size:12.5px; margin:8px 0;}
.aihub-notice{background:var(--tint); color:var(--purple); border-radius:8px; padding:10px 14px; font-size:12.5px; margin-bottom:14px;}
.aihub-empty{color:var(--gray); font-size:13px; padding:16px 0;}
.aihub-stepper{display:flex; align-items:center; margin-bottom:26px; overflow-x:auto; padding-bottom:6px;}
.aihub-step{display:flex; align-items:center; flex-shrink:0;}
.aihub-step .circle{width:26px;height:26px;border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:11.5px; font-weight:700; border:2px solid var(--line); color:var(--gray); background:var(--white); font-family:'DM Sans',sans-serif;}
.aihub-step .label{font-size:11.5px; color:var(--gray); margin:0 8px 0 6px; white-space:nowrap;}
.aihub-step.done .circle{background:var(--green); border-color:var(--green); color:#fff;}
.aihub-step.current .circle{background:var(--purple); border-color:var(--purple); color:#fff; box-shadow:0 0 0 4px var(--tint);}
.aihub-step.current .label{color:var(--purple); font-weight:600;}
.aihub-connector{width:26px; height:2px; background:var(--line); flex-shrink:0;}
.aihub-connector.done{background:var(--green);}
.aihub-code{font-family:monospace; font-size:12px; background:#F7F7FA; padding:10px 12px; border-radius:8px; white-space:pre-wrap; word-break:break-word;}
.dark .aihub-code{background:#0a0a0a;}
.aihub-tiles{display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:14px; margin-bottom:18px;}
.aihub-tile{border:1px solid var(--line); border-radius:12px; padding:14px 16px; background:var(--white);}
.aihub-tile .n{font-size:22px; font-weight:700; font-family:'DM Sans',sans-serif;}
.aihub-tile .t{font-size:12px; color:var(--gray);}
.aihub-modal-backdrop{position:fixed; inset:0; background:rgba(0,12,38,.45); display:flex; align-items:center; justify-content:center; z-index:1000; padding:16px;}
.aihub-modal{width:100%; max-width:420px; margin:0;}
.aihub-subtabs{display:flex; gap:8px; margin-bottom:16px; flex-wrap:wrap;}
.aihub-log-view{max-height:520px; overflow:auto;}
.aihub-log-view .line{display:grid; grid-template-columns:170px 150px 70px 1fr 60px 70px; gap:8px; padding:3px 0; border-bottom:1px solid var(--line);}
.aihub-log-view .line.error{color:var(--red);}
.aihub-log-view .line.warn{color:var(--orange);}
`;

export default function WorkspaceStyles() {
  return <style>{WORKSPACE_STYLES}</style>;
}
