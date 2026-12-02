// FR-8 Paying for a course in one step (test-mode gateway, no real money) and the invoice.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, nice, rupees, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { Load, Page } from '../components/Layout.jsx';
import { Cover } from '../components/Course.jsx';

export function Checkout({ cid }) {
  const { flash } = useSession();
  const navigate = useNavigate();
  const q = useApi(`/checkout/${cid}`);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.error?.status === 409) {
      flash(q.error.message, 'warn', `/course/${cid}`);
      navigate(`/course/${cid}`, { replace: true });
    }
  }, [q.error, cid, flash, navigate]);
  if (q.error?.status === 409) return null;

  // order -> test-mode gateway -> callback, the same three calls a real gateway would need
  const pay = async () => {
    setBusy(true);
    try {
      const { order } = await api(`/checkout/${cid}`, { method: 'POST' });
      const g = await api(`/gateway/${order}`, { method: 'POST', body: { outcome: 'success' } });
      const d = await api('/payment/callback', { method: 'POST', body: g });
      flash(d.message, 'ok', `/invoice/${d.payment_id}`);
      navigate(`/invoice/${d.payment_id}`);
    } catch (ex) {
      flash(ex.message, 'error');
      setBusy(false);
    }
  };
  return (
    <Load q={q}>{({ course: c, gst, total }) => (
      <Page narrow back={[c.title, `/course/${c.id}`]} title="Pay and enrol">
        <section className="card checkout">
          <div className="checkout-course"><Cover c={c} /><div><b>{c.title}</b><small>Class {c.class_level} &middot; {c.board}</small></div></div>
          <dl className="bill">
            <dt>Course fee</dt><dd>{rupees(c.fee)}</dd>
            <dt>GST (18%)</dt><dd>{rupees(gst)}</dd>
            <dt className="total">Total</dt><dd className="total">{rupees(total)}</dd>
          </dl>
          <button className={`btn big full${busy ? ' busy' : ''}`} type="button" onClick={pay} disabled={busy}>Pay {rupees(total)}</button>
          <p className="muted small center">Test mode: the payment gateway is simulated and no money is charged. <Link to={`/course/${c.id}`}>Cancel</Link></p>
        </section>
      </Page>
    )}</Load>
  );
}

export function Invoice({ pid }) {
  const q = useApi(`/invoices/${pid}`);
  return (
    <Load q={q}>{({ invoice: p }) => (
      <Page narrow title="Payment received" sub={`Invoice ${p.order_no}`}
        actions={<Link className="btn big" to={`/learn/${p.course_id}`}>Start learning</Link>}>
        <section className="card invoice">
          <div className="inv-head">
            <div><b>Online Education Portal</b><small>Salt Lake, Kolkata 700091</small></div>
            <div className="right"><b>Tax invoice</b><small>{nice(p.paid_at)}</small></div>
          </div>
          <p>Billed to <b>{p.student}</b> ({p.s_email})</p>
          <dl className="bill">
            <dt>{p.title}</dt><dd>{rupees(p.fee)}</dd>
            <dt>GST (18%)</dt><dd>{rupees(p.amount - p.fee)}</dd>
            <dt className="total">Total paid</dt><dd className="total">{rupees(p.amount)}</dd>
          </dl>
          <p className="muted small">Gateway reference {p.gateway_ref}. <button type="button" className="link noprint" onClick={() => window.print()}>Print this invoice</button></p>
        </section>
      </Page>
    )}</Load>
  );
}
