// Centralized navigation visibility contract; importable for tests.
export function viewControls(view,runStatus){return {scan:view==='findings',report:view==='reports',progress:view==='findings'&&runStatus==='running'};}
