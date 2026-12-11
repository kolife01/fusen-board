export function Header({ status }: { status: string }) {
  return (<header className="app-bar">
    <div className="brand">
      <span className="brand-mark" aria-hidden="true"><i></i></span>
      <h1 lang="en">Fusen Board</h1>
    </div>
    <span className="board-name">マイボード</span>
    <div className="save-indicator" role="status"><span className="save-dot" aria-hidden="true"></span><span id="save-status" data-state={status.includes("できません") ? "error" : "saved"}>{status}</span></div>
  </header>);
}

export function EmptyBoard() {
  return (<div id="empty">
      <div className="paper-stack" aria-hidden="true">
        <div className="paper-back"></div>
        <div className="paper-middle"><i></i><i></i><i></i></div>
        <div className="paper-front"><div className="tape"></div><span className="sketch-row"><i></i><b></b></span><span className="sketch-row"><i></i><b></b></span><span className="sketch-row"><i></i><b></b></span></div>
      </div>
      <h2>最初の付箋を貼ろう</h2>
      <p>ボードの空いている場所をクリックして、そのまま入力。</p>
    </div>);
}
