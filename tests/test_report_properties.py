"""Deterministic report regressions. Never call the live model or deliver mail."""
import datetime as dt
import email
import itertools
import os
import sys
import tempfile
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts/ai_report"))
import run


class ReportProperties(unittest.TestCase):
    def test_archived_issue_survives_every_rerun_and_gap(self):
        # 253215b. A missing archive must not make the next issue collide.
        dates = ["2026-01-01", "2026-01-08", "2026-01-15"]
        for order in itertools.permutations(dates):
            with tempfile.TemporaryDirectory() as tmp:
                for n, date in enumerate(order, 1):
                    self.assertEqual(run.wk.issue_number(tmp, date), n)
                    Path(tmp, f"weekly-{date}.md").write_text(f"title: 周报 No.{n:02}", encoding="utf8")
                for n, date in enumerate(order, 1):
                    self.assertEqual(run.wk.issue_number(tmp, date), n)
                Path(tmp, f"weekly-{order[0]}.md").unlink()
                self.assertEqual(run.wk.issue_number(tmp, "2026-01-22"), 4)

    def test_catchup_excludes_today_and_returns_oldest_gaps_first(self):
        for today in [dt.date(2024, 3, 2), dt.date(2026, 1, 3)]:
            window = [(today - dt.timedelta(days=i)).isoformat() for i in range(7, 0, -1)]
            for mask in range(128):
                existing = {day for i, day in enumerate(window) if mask & (1 << i)}
                names = [f"daily-{day}.md" for day in existing] + [f"weekly-{window[0]}.md"]
                with patch.object(run.os, "listdir", return_value=names):
                    for limit in (0, 1, 3, 7):
                        expected = [day for day in window if day not in existing][:limit]
                        self.assertEqual(run.select_catchup_dates(".", today, limit=limit), expected)

    def test_mail_address_and_acknowledgement_boundary(self):
        # f3d522f. Simulate transport failure before and after sendmail returns.
        for port, failures, quit_fails in itertools.product((465, 587), range(4), (False, True)):
            smtp = Mock()
            sender = "author@example.org"
            smtp.sendmail.side_effect = [TimeoutError()] * failures + [None]
            if quit_fails:
                smtp.quit.side_effect = TimeoutError()
            delays = []

            def send():
                run.rc.send_html_mail("invalid", port, sender, "", "a@test.invalid, b@test.invalid",
                                      "测试", "正文", "<p>正文</p>", sleep_fn=delays.append,
                                      smtp_factory=lambda *a, **kw: smtp)

            if failures == 3:
                self.assertRaises(run.rc.ReportError, send)
            else:
                send()
            attempts = min(failures + 1, 3)
            self.assertEqual(delays, [15, 45][:failures])
            self.assertEqual(smtp.starttls.call_count, attempts if port == 587 else 0)
            self.assertEqual(smtp.sendmail.call_count, attempts)
            for args, _ in smtp.sendmail.call_args_list:
                self.assertEqual(args[:2], (sender, ["a@test.invalid", "b@test.invalid"]))
                self.assertEqual(email.message_from_string(args[2])["From"], sender)

    def test_generate_and_resend_obey_either_dry_run_switch(self):
        with tempfile.TemporaryDirectory() as tmp, ExitStack() as stack:
            now = dt.datetime(2026, 1, 1, tzinfo=run.BJT)
            stack.enter_context(patch.multiple(run, REPORTS_DIR=tmp, HTML_DIR=tmp,
                                               log=Mock(), now_bj=lambda: now))
            stack.enter_context(patch.object(run.tempfile, "gettempdir", return_value=tmp))
            stack.enter_context(patch.object(run.llm, "call", return_value="{}"))
            send = stack.enter_context(patch.object(run, "_send_email", return_value=True))
            for kind, module, generate, record in (
                ("daily", run.dl, run.run_daily, {"briefs": ["brief"]}),
                ("weekly", run.wk, run.run_weekly, {"headline": {"summary": "summary"}}),
            ):
                stack.enter_context(patch.object(module, f"parse_{kind}_json", return_value=record))
                for suffix in ["text", "html", "inner"]:
                    stack.enter_context(patch.object(module, f"render_{kind}_{suffix}", return_value=suffix))
                for dry, enabled in itertools.product(("", "1"), (False, True)):
                    with patch.dict(os.environ, REPORT_DRY_RUN=dry):
                        send.reset_mock()
                        self.assertEqual(generate(send_mail=enabled), 0)
                        self.assertEqual(run.run_resend(kind, send_mail=enabled), 0)
                        self.assertEqual(send.call_count, 2 if enabled and not dry else 0)
