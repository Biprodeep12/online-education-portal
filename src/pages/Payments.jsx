// FR-8 Checkout, the PayDemo gateway page (test mode), invoice and payment history.
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, nice, rupees, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { Load, Page, Tag } from '../components/Layout.jsx';

const tone = (s) => (s === 'Success' ? 'ok' : s === 'Pending' ? 'wait' : 'bad');

export function Checkout({ cid }) {
  const { flash } = useSession();
  const navigate = useNavigate();
  const q = useApi(`/checkout/${cid}`);
  useEffect(() => {
    if (q.error?.status === 409) {
      flash(q.error.message, 'warn', `/course/${cid}`);
      navigate(`/course/${cid}`, { replace: true });
    }
  }, [q.error, cid, flash, navigate]);
  if (q.error?.status === 409) return null;
  const pay = async () => {
    const { order } = await api(`/checkout/${cid}`, { method: 'POST' });
    navigate(`/gateway/${order}`);
  };
  return (
    <Load q={q}>{({ course: c, gst, total }) => (
      <Page crumb="Checkout" title={c.title}>
        <div className="panel" style={{ maxWidth: 560 }}>
          <h2>Order summary</h2>
          <table>
            <tbody>
              <tr><td>Course fee</td><td className="num">{rupees(c.fee)}</td></tr>
              <tr><td>GST (18%)</td><td className="num">{rupees(gst)}</td></tr>
              <tr><td><b>Amount payable</b></td><td className="num"><b>{rupees(total)}</b></td></tr>
            </tbody>
          </table>
          <div className="form-actions"><button className="btn" type="button" onClick={pay}>Pay with gateway</button> <Link to={`/course/${c.id}`}>Cancel</Link></div>
        </div>
      </Page>
    )}</Load>
  );
}

// looks like a separate payment site on purpose
export function Gateway({ order }) {
  const { flash } = useSession();
  const navigate = useNavigate();
  const q = useApi(`/gateway/${order}`);
  const go = async (outcome) => {
    const g = await api(`/gateway/${order}`, { method: 'POST', body: { outcome } });
    try {
      const d = await api('/payment/callback', { method: 'POST', body: g });
      if (d.status === 'Success') {
        flash(d.message, 'ok', `/invoice/${d.payment_id}`);
        return navigate(`/invoice/${d.payment_id}`);
      }
      flash(d.message, 'error', `/course/${d.course_id}`);
      navigate(`/course/${d.course_id}`);
    } catch (ex) {
      flash(ex.message, 'error', `/course/${ex.body.course_id || ''}`);
      navigate(`/course/${ex.body.course_id || ''}`);
    }
  };
  return (
    <div className="gw-page">
      <Load q={q}>{({ payment: p }) => (
        <div className="gw">
          <header>PayDemo Secure Checkout</header>
          <div className="body">
            <p>Merchant: <b>Online Education Portal</b><br />Order: {p.order_no}<br />For: {p.title}</p>
            <p style={{ fontSize: 24, margin: '8px 0' }}><b>{rupees(p.amount)}</b></p>
            <label htmlFor="card">Card number</label><input id="card" value="4111 1111 1111 1111" readOnly />
            <div className="row">
              <div><label htmlFor="exp">Expiry</label><input id="exp" value="12/29" readOnly /></div>
              <div><label htmlFor="cvv">CVV</label><input id="cvv" value="123" readOnly /></div>
            </div>
            <p className="gw-note">Test mode. No real money is charged.</p>
            <div className="gw-actions">
              <button className="btn" type="button" value="success" onClick={() => go('success')}>Pay now</button>
              <button className="btn ghost fail" type="button" value="fail" onClick={() => go('fail')}>Simulate failure</button>
              <button className="btn ghost" type="button" value="cancel" onClick={() => go('cancel')}>Cancel</button>
            </div>
          </div>
        </div>
      )}</Load>
    </div>
  );
}

export function Invoice({ pid }) {
  const q = useApi(`/invoices/${pid}`);
  return (
    <Load q={q}>{({ invoice: p }) => (
      <Page crumb="Payments" title={`Invoice ${p.order_no}`} actions={<button className="btn ghost noprint" type="button" onClick={() => window.print()}>Print</button>}>
        <div className="invoice">
          <div className="head">
            <div><b className="org">Online Education Portal</b><br /><small>Salt Lake, Kolkata 700091</small></div>
            <div style={{ textAlign: 'right' }}><b>TAX INVOICE</b><br /><small>{p.order_no}<br />{nice(p.paid_at)}</small></div>
          </div>
          <p>Billed to: <b>{p.payer}</b><br />Student: {p.student} ({p.s_email})</p>
          <table>
            <thead><tr><th>Item</th><th className="num">Amount</th></tr></thead>
            <tbody>
              <tr><td>{p.title}: course access</td><td className="num">{rupees(p.fee)}</td></tr>
              <tr><td>GST 18%</td><td className="num">{rupees(p.amount - p.fee)}</td></tr>
              <tr><td><b>Total paid</b></td><td className="num"><b>{rupees(p.amount)}</b></td></tr>
            </tbody>
          </table>
          <p style={{ marginTop: 16 }}><small>Gateway reference: {p.gateway_ref} &middot; Status: {p.status}</small></p>
        </div>
      </Page>
    )}</Load>
  );
}

export function PaymentList() {
  const q = useApi('/payments');
  return (
    <Load q={q}>{({ payments }) => (
      <Page title="Payments">
        <div className="panel">
          <table>
            <thead><tr><th>Order</th><th>Course</th><th className="num">Amount</th><th>Status</th><th /></tr></thead>
            <tbody>
              {payments.length ? payments.map((p) => (
                <tr key={p.id}>
                  <td>{p.order_no}</td><td>{p.title}</td><td className="num">{rupees(p.amount)}</td>
                  <td><Tag kind={tone(p.status)}>{p.status}</Tag></td>
                  <td className="num">{p.status === 'Success' && <Link to={`/invoice/${p.id}`}>Invoice</Link>}</td>
                </tr>
              )) : <tr><td colSpan={5} className="muted">No payments yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Page>
    )}</Load>
  );
}

export { tone as payTone };
