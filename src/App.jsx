// All page paths of the portal. The API checks roles again, so a wrong role only sees "not authorised".
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useSession } from './session.jsx';
import { ErrorView, Shell } from './components/Layout.jsx';
import { Home, Login, Register, Verify } from './pages/Auth.jsx';
import { CourseDetail, CourseList, StudentHome } from './pages/Courses.jsx';
import { JoinClass, Learn, Lesson, Timetable } from './pages/Learning.jsx';
import { Result, TakeTest, TestList } from './pages/Tests.jsx';
import { Doubts, Progress } from './pages/Doubts.jsx';
import { Checkout, Gateway, Invoice, PaymentList } from './pages/Payments.jsx';
import { Attendance, BatchReport, TeachClasses, TeachContent, TeachDoubts, TeachTests, TeacherHome } from './pages/Teacher.jsx';
import { AdminCourses, AdminReports, AdminUsers } from './pages/Admin.jsx';

// passes one URL parameter to the page as a prop, and remounts the page when it changes
const P = (Comp, name, prop = name) => function WithParam() {
  const params = useParams();
  return <Comp key={params[name]} {...{ [prop]: params[name] }} />;
};

function NeedLogin({ children }) {
  const { me } = useSession();
  const { pathname, search } = useLocation();
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
  return children;
}

function Dashboard() {
  const { me } = useSession();
  if (me.role === 'student') return <StudentHome />;
  const to = { admin: '/admin/reports', teacher: '/teach', parent: `/progress/${me.child_id}` }[me.role];
  return <Navigate to={to} replace />;
}

const CourseP = P(CourseDetail, 'id');
const LearnP = P(Learn, 'cid');
const LessonP = P(Lesson, 'id');
const JoinP = P(JoinClass, 'id');
const TestP = P(TakeTest, 'id');
const ResultP = P(Result, 'aid');
const ProgressP = P(Progress, 'sid');
const CheckoutP = P(Checkout, 'cid');
const GatewayP = P(Gateway, 'order');
const InvoiceP = P(Invoice, 'pid');
const AttendanceP = P(Attendance, 'id');

const member = [
  ['/dashboard', <Dashboard />],
  ['/learn/:cid', <LearnP />],
  ['/lesson/:id', <LessonP />],
  ['/classes', <Timetable />],
  ['/classes/:id/join', <JoinP />],
  ['/tests', <TestList />],
  ['/test/:id', <TestP />],
  ['/result/:aid', <ResultP />],
  ['/doubts', <Doubts />],
  ['/progress', <Progress />],
  ['/progress/:sid', <ProgressP />],
  ['/checkout/:cid', <CheckoutP />],
  ['/invoice/:pid', <InvoiceP />],
  ['/payments', <PaymentList />],
  ['/teach', <TeacherHome />],
  ['/teach/content', <TeachContent />],
  ['/teach/classes', <TeachClasses />],
  ['/teach/classes/:id/attendance', <AttendanceP />],
  ['/teach/tests', <TeachTests />],
  ['/teach/doubts', <TeachDoubts />],
  ['/teach/report', <BatchReport />],
  ['/admin/reports', <AdminReports />],
  ['/admin/users', <AdminUsers />],
  ['/admin/courses', <AdminCourses />],
];

export default function App() {
  const { me } = useSession();
  if (me === undefined) return null; // still asking the server who is logged in
  return (
    <Routes>
      <Route path="/gateway/:order" element={<NeedLogin><GatewayP /></NeedLogin>} />
      <Route path="/login" element={<Shell bare><Login /></Shell>} />
      <Route path="/register" element={<Shell bare><Register /></Shell>} />
      <Route path="/verify" element={<Shell bare><Verify /></Shell>} />
      <Route path="/" element={<Shell><Home /></Shell>} />
      <Route path="/courses" element={<Shell><CourseList /></Shell>} />
      <Route path="/course/:id" element={<Shell><CourseP /></Shell>} />
      {member.map(([path, el]) => <Route key={path} path={path} element={<NeedLogin><Shell>{el}</Shell></NeedLogin>} />)}
      <Route path="*" element={<Shell><ErrorView /></Shell>} />
    </Routes>
  );
}
