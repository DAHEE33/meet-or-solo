import { ReactNode } from 'react';
import BottomTabBar from './BottomTabBar';
import DemoModeBanner from '../demo/DemoModeBanner';

interface MobileLayoutProps {
  children: ReactNode;
  /** 상세/로그인 등 탭바가 필요 없는 화면에서 false */
  showTabBar?: boolean;
}

export default function MobileLayout({ children, showTabBar = true }: MobileLayoutProps) {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-sand shadow-xl">
      {/* 체험 계정일 때만 보인다(docs/33 5.3). 모든 사용자 화면이 이 레이아웃을 거친다. */}
      <DemoModeBanner />
      <div className={showTabBar ? 'flex-1 pb-24' : 'flex-1'}>{children}</div>
      {showTabBar && <BottomTabBar />}
    </div>
  );
}
