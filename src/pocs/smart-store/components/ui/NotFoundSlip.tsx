import Link from "next/link";
import { BackButton } from "./BackButton";
import { EmptyState } from "./EmptyState";
import ui from "./ui.module.css";

/** 404 inside the module: deleted, or an address from before a reset. */
export function NotFoundSlip({ title, href, linkLabel }: { title: string; href: string; linkLabel: string }) {
  return (
    <div className={ui.slip}>
      <EmptyState
        title={title}
        action={
          <div className={ui.emptyActions}>
            <BackButton />
            <Link href={href} className={ui.btn}>
              {linkLabel}
            </Link>
          </div>
        }
      >
        삭제했거나, 샘플 데이터를 초기화하기 전의 주소예요. 지금 있는 상품과 주문은 목록에서 볼 수 있어요.
      </EmptyState>
    </div>
  );
}
