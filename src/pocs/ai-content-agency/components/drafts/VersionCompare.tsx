import Link from "next/link";
import { Fragment } from "react";
import { formatNumber } from "@/core/format";
import { diffSize, diffWords } from "../../domain/diff";
import { josa } from "../../domain/korean";
import styles from "./drafts.module.css";

interface Version {
  version: number;
  title: string;
  body: string;
}

const TAG = { same: "span", added: "ins", removed: "del" } as const;

function Marked({ before, after }: { before: string; after: string }) {
  return diffWords(before, after).map((part, i) => {
    const Tag = TAG[part.type];
    // "##" starts a subheading in the stored text; readers see the word instead.
    const pieces = part.text.split(/##(?=\s|$)/);
    return (
      <Tag key={i}>
        {pieces.map((piece, j) => (
          <Fragment key={j}>
            {j > 0 ? <span className={styles.headMark}>소제목</span> : null}
            {piece}
          </Fragment>
        ))}
      </Tag>
    );
  });
}

/** One version against the one before it, with every change marked in place. */
export function VersionCompare({
  draftId,
  before,
  after,
  current,
}: {
  draftId: string;
  before: Version;
  after: Version;
  current: number;
}) {
  const { added, removed } = diffSize(diffWords(before.body, after.body));
  const plain = `/ai-content-agency/drafts/${draftId}${after.version === current ? "" : `?v=${after.version}`}`;
  return (
    <>
      <div className={styles.previewBar} role="status">
        <span>
          v{before.version}에서 {josa(`v${after.version}`, "으로/로")} 바뀐 곳 · {formatNumber(added)}자 더하고{" "}
          {formatNumber(removed)}자 뺐어요
        </span>
        <Link href={plain}>표시 없이 읽기</Link>
      </div>
      <div className={`${styles.document} ${styles.compare}`}>
        {before.title === after.title ? null : (
          <p className={styles.compareTitle}>
            제목: <Marked before={before.title} after={after.title} />
          </p>
        )}
        <Marked before={before.body} after={after.body} />
      </div>
    </>
  );
}
