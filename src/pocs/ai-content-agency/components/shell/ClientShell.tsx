import Link from "next/link";
import { Grommets } from "./Grommets";
import styles from "./shell.module.css";

/**
 * What a client sees (글 맡기기, 접수 안내, 납품서): a slim cobalt strip with the agency's wordmark, the page, and the
 * sample note. No operator menu, no demo controls.
 */
export function ClientShell({ role, children }: { role: string; children: React.ReactNode }) {
  return (
    <>
      <header className={`${styles.masthead} ${styles.clientMasthead}`}>
        <Grommets />
        <div className={styles.mastheadInner}>
          <span className={styles.wordmark}>
            글<em>품</em>
          </span>
          <span className={styles.clientRole}>{role}</span>
          <div className={styles.mastheadEnd}>
            <span className={styles.sampleTag} title="고객·의뢰·원고는 모두 예시 데이터예요">
              샘플
            </span>
          </div>
        </div>
      </header>
      <main className={`${styles.main} ${styles.clientMain}`} id="main" tabIndex={-1}>
        {children}
      </main>
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <p className={styles.footerNote}>
            <strong>글품</strong> · 시안을 쓰고 에디터가 검수해 납품해요. 이 화면은 체험판이라 실제 의뢰나 결제는 이뤄지지 않아요.
          </p>
          <Link href="/ai-content-agency" className={styles.hubLink}>
            직원 작업실로
          </Link>
        </div>
      </footer>
    </>
  );
}
