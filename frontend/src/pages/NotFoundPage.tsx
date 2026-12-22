import { Link } from 'react-router-dom';
import MobileLayout from '../components/layout/MobileLayout';

/** 등록되지 않은 주소로 들어왔을 때 빈 화면 대신 보여준다. */
export default function NotFoundPage() {
  return (
    <MobileLayout showTabBar={false}>
      <main className="flex min-h-[70vh] flex-col items-center justify-center gap-3 px-5 text-center">
        <h1 className="text-lg font-bold text-ink">페이지를 찾을 수 없어요</h1>
        <p className="text-sm text-ink/55">주소가 바뀌었거나 없는 페이지예요.</p>
        <Link
          to="/"
          replace
          className="mt-2 rounded-2xl bg-coral px-8 py-3.5 text-[14px] font-bold text-white active:opacity-90"
        >
          홈으로
        </Link>
      </main>
    </MobileLayout>
  );
}
