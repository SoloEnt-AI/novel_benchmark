// 「多模型 × 三位 AI 评审」系列报告的共用版式：meta.json 里写 "template": "suite" 的期用它生成正文。
// 数字全部来自 data/scores.json，文字来自 content.json；这里只负责计算与排版。
// 所有中文串都先经 t() 翻译再输出，译文在 en/suite.json（共用）与 en/reports/<slug>.json（各期）。

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const fill = (s, vals) => String(s).replace(/%(\w+)/g, (_, k) => (k in vals ? vals[k] : `%${k}`));
const round1 = (n) => Math.round(n * 10 + 1e-9) / 10;
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

export const SUITES = {
	W: { dims: ['文笔', '细节与设定', '剧情与冲突', '爽点与节奏', '网文感与结构', '冗余控制'], weights: [10, 20, 20, 20, 20, 10] },
	U: { dims: ['原作理解', '美国文化理解', '人物深度', '文学叙事', '结构与结局', '改编取舍'], weights: [20, 25, 20, 15, 15, 5] },
	F: { dims: ['原作理解', '痛点洞察', '分歧与因果', '人物主动性', '新意与原作辨识度', '长篇支撑'], weights: [25, 20, 20, 15, 10, 10] },
};

/** 校验并汇总一期的评分：均分、名次、分歧 */
export function summarize(scores) {
	const { weights } = SUITES[scores.suite];
	const models = scores.models.map((m) => {
		if (m.grades.length !== 3 || m.grades.some((g) => g.length !== weights.length)) throw new Error(`${scores.task} ${m.name}：需要三位评审的六项等级`);
		if (scores.judges?.length !== 3) throw new Error(`${scores.task}：judges 需要三位评审的模型名`);
		if (m.passed > scores.checks.length) throw new Error(`${scores.task} ${m.name}：核验通过数超出总数`);
		const judges = m.grades.map((g) => round1(g.reduce((s, x, i) => s + (x * weights[i]) / 5, 0)));
		return {
			...m,
			judges,
			total: round1(mean(judges)),
			exact: mean(judges), // 跨题、跨模型再平均时用，避免重复舍入
			dims: weights.map((_, i) => mean(m.grades.map((g) => g[i]))),
			spread: Math.max(...judges) - Math.min(...judges),
		};
	});
	models.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
	models.forEach((m, i) => (m.rank = i && models[i - 1].total === m.total ? models[i - 1].rank : i + 1));
	return { ...scores, models };
}

export function renderSuite({ report, content, scores, all, notes, lang, t }) {
	const s = summarize(scores);
	const { dims, weights } = SUITES[s.suite];
	const T = (str, vals = {}) => esc(fill(t(str), vals));
	const paras = (list) => list.map((p) => `<p class="note">${T(p)}</p>`).join('\n');
	const n = s.models.length;
	const isW = s.suite === 'W';
	// 三位评审的模型名；评审与作者是同一模型即为自评
	const { judges } = s;
	// soloent.ai 上的稿件页上线后，在 meta.json 里把 runPages 设为 true 才显示链接
	const linked = report.runPages === true;
	const modelUrl = (m) => `https://soloent.ai/zh/models/${m.slug}/soloentbench/${s.batch}-r1`;

	let no = 0;
	const chapter = (id, title, sub, body) => `<section class="chapter" id="${id}">
    <div class="wrap">
      <div class="chead reveal">
        <div class="cnum">${String(no++).padStart(2, '0')}</div>
        <div><h2>${title}</h2><p class="sub">${sub}</p></div>
      </div>
      ${body}
    </div>
  </section>`;

	const rankTable = `<div class="card pad reveal"><div class="scroller"><table class="nostick hm rank">
    <thead><tr><th class="l">${T('模型')}</th><th class="barcol"></th><th>${T('均分')}</th>${judges.map((j) => `<th>${esc(j)}</th>`).join('')}<th>${T('核验通过')}</th></tr></thead>
    <tbody>${s.models
			.map(
				(m) => `<tr><td class="l"><span class="rk">${m.rank}</span>${isW || !linked ? `<b>${esc(m.name)}</b>` : `<a href="${modelUrl(m)}"><b>${esc(m.name)}</b></a>`}</td>
      <td class="barcol"><span class="bar"><i style="width:${m.total}%"></i></span></td><td class="tot">${m.total}</td>
      ${m.judges.map((j, i) => `<td class="jd">${j}${judges[i] === m.name ? `<small>${T('自评')}</small>` : ''}</td>`).join('')}<td class="jd">${m.passed}/${s.checks.length}</td></tr>`
			)
			.join('')}</tbody></table></div></div>`;

	const heat = `<div class="card pad reveal"><div class="scroller"><table class="nostick hm">
    <thead><tr><th class="l">${T('模型')}</th>${dims.map((d, i) => `<th>${T(d)}<br />${weights[i]}</th>`).join('')}<th>${T('均分')}</th></tr></thead>
    <tbody>${s.models
			.map(
				(m) => `<tr><td class="l"><span class="rk">${m.rank}</span><b>${esc(m.name)}</b></td>${m.dims
					.map((g) => `<td><span class="c g${Math.round(g)}">${g.toFixed(1)}</span></td>`)
					.join('')}<td class="tot">${m.total}</td></tr>`
			)
			.join('')}
      <tr class="avg"><td class="l">${T('全场平均')}</td>${dims.map((_, i) => `<td>${round1(mean(s.models.map((m) => m.dims[i]))).toFixed(1)}</td>`).join('')}<td>${round1(mean(s.models.map((m) => m.exact))).toFixed(1)}</td></tr>
    </tbody></table></div>${paras(content.dims)}</div>`;

	const checks = `<div class="card pad reveal"><ol class="cks">${s.checks
		.map(
			(c) => `<li><span class="ck-t">${c.chapter ? `<small>${T('第 %n 章', { n: c.chapter })}</small>` : ''}${T(c.text)}</span>
      <span class="ck-n${c.passed < n ? ' miss' : ''}">${c.passed}/${n}</span></li>`
		)
		.join('')}</ol>${paras(content.checks)}</div>`;

	const lo = Math.floor(Math.min(...s.models.flatMap((m) => m.judges)) / 10) * 10;
	const x = (v) => ((v - lo) / (100 - lo)) * 100;
	const ticks = Array.from({ length: (100 - lo) / 10 + 1 }, (_, i) => lo + i * 10);
	const spread = `<div class="card pad reveal">
      ${s.models
				.map((m) => {
					const [a, b] = [Math.min(...m.judges), Math.max(...m.judges)];
					return `<div class="dp-row"><span class="dp-name">${esc(m.name)}</span><span class="dp-track"><i class="dp-range" style="left:${x(a)}%;width:${x(b) - x(a)}%"></i>${m.judges
						.map((j, i) => `<i class="dp-dot in j${i + 1}" style="left:${x(j)}%" title="${esc(judges[i])} · ${j}"></i>`)
						.join('')}<i class="dp-mean" style="left:${x(m.total)}%"></i></span><span class="dp-val${m.spread >= 15 ? ' out' : ''}">${T('差 %n', { n: m.spread })}</span></div>`;
				})
				.join('\n')}
      <div class="dp-axis">${ticks.map((v) => `<span>${v}</span>`).join('')}</div>
      <div class="legend">${judges.map((j, i) => `<span><i class="k j${i + 1}"></i>${esc(j)}</span>`).join('')}<span><i class="k m"></i>${T('均分')}</span></div>
      ${paras(content.spread)}</div>`;

	const findings = `<div class="fgrid">${content.findings
		.map((f) => `<article class="card pad fcard reveal"><h3>${T(f.title)}</h3>${f.body.map((p) => `<p>${T(p)}</p>`).join('')}</article>`)
		.join('')}</div>`;

	// 跨题对照：W 题看十题平均，U / F 两题单列；十道正文题都发布后才显示
	const sums = new Map([...all.values()].map((x) => [x.task, summarize(x)]));
	const of = (task, slug) => sums.get(task)?.models.find((m) => m.slug === slug);
	const wTasks = [...sums.keys()].filter((k) => k[0] === 'W');
	const cross = wTasks.length < 10 ? '' : `<div class="card pad reveal"><div class="scroller"><table class="nostick hm xt">
    <thead><tr><th class="l">${T('模型')}</th><th>${T('本题')}</th><th>${T('正文十题平均')}</th><th>${T('相差')}</th><th>${T('文化改编')}</th><th>${T('同人策划')}</th></tr></thead>
    <tbody>${s.models
			.map((m) => {
				const w = round1(mean(wTasks.map((k) => of(k, m.slug).exact)));
				const d = round1(m.total - w);
				return `<tr><td class="l"><span class="rk">${m.rank}</span><b>${esc(m.name)}</b></td><td class="tot">${m.total}</td><td class="tot">${w}</td><td class="${d > 0 ? 'up' : d < 0 ? 'down' : 'flat'}">${d > 0 ? '+' : ''}${d}</td><td class="jd">${of('U03', m.slug).total}</td><td class="jd">${of('F03', m.slug).total}</td></tr>`;
			})
			.join('')}</tbody></table></div>
      <p class="note">${T('每个模型每题只有一份稿件，单题高低可能来自一次生成的随机性，十题平均更有参考价值。三类任务用不同的量表，分数不宜直接相减。')}</p></div>`;

	const cards = notes
		? `<div class="whogrid">${s.models
				.map((m) => {
					return `<article class="who reveal"><div class="who-head"><span class="who-rank">#${m.rank}</span><span class="who-name">${esc(m.name)}</span><span class="who-score">${m.total}</span></div>
        <p lang="zh"><span class="lab">${T('保留')}</span>__NOTE_${m.slug}_keep__</p><p lang="zh"><span class="lab">${T('先改')}</span>__NOTE_${m.slug}_fix__</p>
        <p class="note">${T('评语：%name', { name: notes[m.slug].judge })}</p>${linked ? `<a class="openw" href="${modelUrl(m)}">${T('读原文与三位评审的解读')}</a>` : ''}</article>`;
				})
				.join('')}</div>`
		: '';

	const pending = `<div class="card pad reveal pend"><h3 class="ct">${T(isW ? '真人评分待更新' : '专家评估待更新')}</h3>${
		isW
			? `<p class="note">${T('这道题的 15 份正文正在 SoloEnt 控制台参加匿名评选，时间为北京时间 2026 年 12 月 25 日 16:00 至 2027 年 1 月 1 日 16:00。读者按同样的六项打分，并猜作者是哪个模型。评选结束后，这里会补上真人评分、原文和逐稿评语。')}</p>
      <p style="margin-top:16px"><a class="btn" href="https://soloent.ai/${lang.id}/dashboard/bench-vote">${T('去参加评选')}</a></p>`
			: `<p class="note">${T('目前的分数全部来自三位 AI 评审。专家评估完成后，会在这里单列，并与 AI 评分对照。')}</p>`
	}</div>`;

	const limits = `<div class="card pad reveal"><dl class="lim">${content.limits.map((l) => `<dt>${T(l.title)}</dt><dd>${T(l.body)}</dd>`).join('')}</dl></div>`;

	const html = `<main>
  <header id="hero" class="hero hero-gradient">
    <div class="wrap">
      <span class="tag eyebrow">${T('第 %n 期', { n: report.issue })} · ${esc(report.brandSub)} · ${report.date.replace(/-/g, '.')}</span>
      <h1>${T(content.h1[0])}<em>${T(content.h1[1])}</em></h1>
      <p class="lede">${T(content.lede)}</p>
      <div class="herocta"><a class="btn" href="#rank">${T('看总榜')}</a><a class="btn-ghost" href="#limits">${T('可比性')}</a></div>
      <div class="statrow">${report.stats.map((x) => `<div class="stat"><b class="num" data-count="${x.value}">0</b><span>${esc(x.label)}</span></div>`).join('')}</div>
    </div>
  </header>
  ${chapter('task', T('这期测什么'), T(content.taskSub), `<div class="twocol reveal"><div class="card pad"><h3 class="mini">${T('题目')}</h3>${paras(content.task)}</div><div class="card pad"><h3 class="mini">${T('评法')}</h3>${paras(content.method)}</div></div>`)}
  ${chapter('rank', T(content.rankTitle), T('三位评审总分的平均，满分 100。同分并列。'), `${rankTable}<div class="card pad reveal" style="margin-top:20px">${paras(content.rank)}</div>`)}
  ${chapter('dims', T(content.dimsTitle), T('每格是三位评审等级的平均，0 最低、5 最高；表头数字是权重。'), heat)}
  ${chapter('outline', T(content.checksTitle), T('右侧数字是通过的稿件数，以多数评审的判断为准。核验不计入总分。'), checks)}
  ${chapter('spread', T(content.spreadTitle), T('圆点是三位评审各自的总分，竖线是平均。相差 15 分以上的用红字标出。'), spread)}
  ${chapter('findings', T('写作观察'), T(isW ? '综合三位评审的意见。评选期间不引用原句，也不点名是哪份稿件。' : '综合三位评审的意见。'), findings)}
  ${notes ? chapter('who', T('逐个模型：保留什么，先改什么'), T('每个模型取一位评审的评语，选打分最接近均分的那位，不取自评。评语保持原文。'), cards) : ''}
  ${cross ? chapter('cross', T('放到全部十二道题里看'), T('同一批 15 个模型还写了其他题目，这里对照它们的平均表现。'), cross) : ''}
  ${chapter('human', T(isW ? '真人评分' : '专家评估'), T('留给下一次更新。'), pending)}
  ${chapter('limits', T('这些结论在什么范围内成立'), T('读分数前先看这一节。'), limits)}
</main>`;

	return {
		template: html,
		// 评审原话保持中文，翻译与漏译统计之后再注入
		html: notes ? html.replace(/__NOTE_([a-z0-9-]+)_(keep|fix)__/g, (_, slug, k) => esc(notes[slug][k])) : html,
	};
}
