import { cx } from "../ui/cx";
import styles from "./StoryTalk.module.css";

/** 12/9 대화 창 마지막 쪽 아래 「할 일: …」 (시스템 문구 — 대사를 외우지 않아도 되게. 장면 연출 StoryCine도 같은 것) */
export function StoryTodoLines({ todo, className }: { todo: readonly string[]; className?: string }) {
  return (
    <div className={cx(styles.todo, className)} role="note">
      {todo.map((t) => (
        <p key={t}>
          <b>할 일</b> {t}
        </p>
      ))}
    </div>
  );
}
