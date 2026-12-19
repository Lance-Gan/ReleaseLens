'use strict';
// Each row contains a timestamp in seconds followed by English and Chinese text.
window.ReleaseLensFilms = {
  "trailer": {
    "duration": 30,
    "chapters": [
      [0, "The upgrade", "版本升级"],
      [4, "The release map", "附件连线"],
      [8, "Follow the files", "核对文件"],
      [12, "The CPU label", "架构标记"],
      [16, "Find a build", "查找构建"],
      [20, "Put it in CI", "接入 CI"],
      [25, "ReleaseLens", "ReleaseLens"]
    ],
    "lines": [
      [0, "An install script requests bat_0.26.1_i686.deb. Changing the version alone gives a missing filename.", "安装脚本原先使用 bat_0.26.1_i686.deb。只替换版本号后，目标清单中找不到这个名称。"],
      [4, "Both releases contain 21 files. Eighteen names match, three are missing, and three are new.", "两个版本各有 21 个附件。18 个文件名匹配，3 个未匹配，另有 3 个新增。"],
      [8, "Select a filename to follow its path through the GitHub release. Solid lines join exact matches.", "选择文件，沿着连线查看对应关系。实线连接替换版本后名称完全匹配的文件。"],
      [12, "The missing i686 package has a possible i386 replacement. Verify CPU support before switching.", "预期的 i686 安装包缺失。i386 只是候选，替换前仍需确认处理器要求。"],
      [16, "Search for amd64.deb, then inspect the matching filename and its published SHA-256.", "搜索 amd64.deb，查看匹配的文件名和发布清单中的 SHA-256。"],
      [20, "Export the same check as a pinned GitHub Actions step or a CLI command.", "把同一次检查导出为固定版本的 GitHub Actions 步骤或命令行指令。"],
      [25, "Open the offline example at lance-gan.github.io/ReleaseLens/.", "打开 lance-gan.github.io/ReleaseLens/，试用内置离线示例。"]
    ]
  },
  "demo": {
    "duration": 105,
    "chapters": [
      [0, "Start here", "从示例开始"],
      [8, "Live check", "联网对比"],
      [22, "Inspect a change", "核对变化"],
      [40, "Review the list", "逐项复核"],
      [49, "Find a build", "查找安装包"],
      [59, "Verify a digest", "核对摘要"],
      [69, "Export & reopen", "导出与复查"],
      [84, "Batch checks", "批量检查"]
    ],
    "lines": [
      [0, "Check a GitHub release. Follow a real package from one version to the next.", "核对 GitHub 发布附件。跟随一个真实安装包，比较前后两个版本。"],
      [4, "Open the bat example. The example loads offline. A is the base release. B is the target.", "打开 bat 离线示例。首次启动显示英文。点右上角「中文」即可切换。A 是原版本，B 是目标版本。"],
      [8, "Open Commands with ⌘ K or Ctrl K. Enter a repository, a base tag and a target tag on one line.", "按 ⌘ K 或 Ctrl K 打开命令面板。在同一行输入仓库、原版本和目标版本，用空格隔开。"],
      [11.4, "Enter “sharkdp/bat v0.26.1 v0.27.0”. Press Enter to fill the fields. You can still edit them.", "输入「sharkdp/bat v0.26.1 v0.27.0」。按回车填入参数。此时可以继续编辑，还没有联网。"],
      [15, "Select Compare to read GitHub release metadata. The files themselves stay on GitHub.", "点击「对比」，读取 GitHub 发布清单。这一步只读取元数据，不下载附件。"],
      [18.3, "Each release lists 21 files. 18 expected names match. Three are missing and three are new.", "两个版本各有 21 个附件。18 个名称匹配，3 个预期名称缺失，另有 3 个新增文件。"],
      [22, "Select bat_0.26.1_i686.deb in column A. The cross marks the missing name. Follow the dotted line to the question mark.", "在 A 列选择 bat_0.26.1_i686.deb。叉号表示预期文件名缺失。沿着带问号的虚线查看候选。"],
      [26.3, "Compare i686 with i386. The CPU label changed. Confirm compatibility with the publisher.", "对照 i686 和 i386。两个包的架构标记不同。请查阅上游说明，确认能否替换。"],
      [30.6, "Use Locate candidate, then Back to original. The candidate has its own entry in column B.", "点击「定位候选文件」，然后点击「返回原文件」。B 列中的候选是独立的新增文件，仍需人工核实。"],
      [35.4, "Switch to URL to isolate one download. For your own check, paste a fixed release asset URL and enter the target tag.", "切到「链接」，单独检查一个附件。检查自己的链接时，粘贴固定版本的附件地址，再输入目标版本。"],
      [40, "Select Releases, then Unmatched. The list now contains just the three missing names.", "返回「版本」，选择「未匹配」。此时只显示 3 个预期名称缺失的文件。"],
      [44, "Mark a file viewed. Move to the next change. The shortcuts are V and ]. Viewing a file leaves its verdict intact.", "标为已查看，再跳到下一处变化。也可以按 V 标记、按 ] 跳转。已查看标记不会改变核对结果。"],
      [49, "Select All, then open Commands again. Type amd64.deb and choose bat_0.26.1_amd64.deb.", "切回「全部」，再次打开命令面板。输入 amd64.deb，选择 bat_0.26.1_amd64.deb。"],
      [54, "The solid line means the filename matches. Select a rounded file size to see the exact byte count.", "实线表示替换版本号后文件名匹配。点击文件大小，切换到精确字节数。"],
      [59, "Select the target SHA-256. Paste a digest or choose a local file up to 64 MiB. The file stays on your device.", "点击目标文件的 SHA-256。粘贴摘要，或选择不超过 64 MiB 的本机文件。文件留在本机。"],
      [64, "One digit is different in this test value. A mismatch means you should check the file and the digest source.", "演示中故意改动了一位测试摘要。出现不一致时，应核对选择的文件和摘要来源。"],
      [69, "Open Export and choose Use in CI or CLI. Copy the generated step or command to repeat this comparison with fixed tags.", "打开「导出」，选择「接入 CI 或命令行」。复制自动生成的步骤或命令，固定这两个版本，方便再次检查。"],
      [75, "Choose Export → Download JSON. Keep the JSON report to review the same inventory offline.", "选择「导出」里的「下载 JSON」。保存报告后，可以离线复查同一份清单。"],
      [79, "Choose ReleaseLens → Open JSON report. Select the file you just saved. The app recalculates the result locally.", "从左上角菜单选择「打开 JSON 报告」。选中刚才保存的文件。应用会在本地重新计算结果。"],
      [84, "Open Batch checks and select Use sample list. Enter up to 25 checks, one per line, or import a saved list.", "打开「批量检查」，点击「载入示例清单」。每行一项，最多 25 项，也可以导入保存过的清单。"],
      [89.5, "Click a preview line number to find the input. Check the repository and tags before running the batch.", "点击预览中的行号，定位输入原文。运行前，检查每一行的仓库和版本。"],
      [93, "Select Run checks. Here one check passed, two need review and none are incomplete.", "点击「运行检查」。本次示例有 1 项通过，2 项需复核，0 项未完成。"],
      [97, "Save the batch report or open a result. Use Download JSON to bring all three results back into ReleaseLens later.", "保存批量报告，或点开某一项继续核对。选择「下载 JSON」，下次可以一次性导入这三项结果。"],
      [101, "Try your own repository. Open ReleaseLens and start with a pinned release tag.", "试试你的仓库。打开 ReleaseLens，从一个固定版本标签开始。"]
    ]
  }
};
