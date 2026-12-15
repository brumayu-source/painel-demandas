import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function ResetPassword() {
  const { updatePassword, cancelPasswordRecovery } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [status, setStatus] = useState(null); // { kind: 'err' | 'ok', msg }
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (password.length < 6) {
      setStatus({ kind: 'err', msg: 'A senha precisa ter pelo menos 6 caracteres.' });
      return;
    }
    if (password !== confirm) {
      setStatus({ kind: 'err', msg: 'As senhas não coincidem.' });
      return;
    }
    setSending(true);
    setStatus(null);
    const { error } = await updatePassword(password);
    setSending(false);
    if (error) {
      setStatus({ kind: 'err', msg: 'Não foi possível salvar: ' + error.message });
      return;
    }
    setDone(true);
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-brand">
          <img src="/logo-ume.png" alt="umê" className="login-logo" />
        </div>
        <p className="login-eyebrow">painel de demandas</p>
        <h1>Nova senha</h1>
        {done ? (
          <>
            <p className="sub">Senha atualizada com sucesso. Você já pode continuar.</p>
            <button className="btn btn-primary" type="button" onClick={() => window.location.reload()}>
              Continuar
            </button>
          </>
        ) : (
          <>
            <p className="sub">Escolha uma nova senha de acesso.</p>
            <form onSubmit={handleSubmit}>
              <input
                type="password"
                required
                placeholder="Nova senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
              />
              <input
                type="password"
                required
                placeholder="Confirme a nova senha"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <button className="btn btn-primary" type="submit" disabled={sending}>
                {sending ? 'Salvando…' : 'Salvar nova senha'}
              </button>
            </form>
            {status && <div className={`login-status ${status.kind}`}>{status.msg}</div>}
            <button type="button" className="login-link-btn" onClick={cancelPasswordRecovery}>
              Cancelar e voltar pro login
            </button>
          </>
        )}
      </div>
    </div>
  );
}
