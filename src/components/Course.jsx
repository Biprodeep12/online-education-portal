// Course card with a coloured cover: one colour per subject so a course is easy to spot again.
import { Link } from 'react-router-dom';
import { inr } from '../api.js';

const SUBJECT = {
  Mathematics: 'math',
  Physics: 'phys',
  Chemistry: 'chem',
  Biology: 'bio',
};

export const coverOf = (subject) => SUBJECT[subject] || 'other';

export function Cover({ c, big = false }) {
  return (
    <div className={`cover ${coverOf(c.subject)}${big ? ' big' : ''}`} aria-hidden="true">
      <span className="cover-class">{c.class_level}</span>
      <span className="cover-sub">{c.subject}</span>
    </div>
  );
}

// `to` changes where the card leads; `foot` replaces the price line
export function CourseCard({ c, to, foot }) {
  return (
    <article className="course-card">
      <Cover c={c} />
      <div className="course-body">
        <h3><Link to={to || `/course/${c.id}`} className="stretch">{c.title}</Link></h3>
        <p className="meta">{c.board} &middot; {c.teacher || 'Teacher to be assigned'}</p>
        {foot !== undefined ? foot : <p className={`price${c.fee ? '' : ' free'}`}>{inr(c.fee)}</p>}
      </div>
    </article>
  );
}
