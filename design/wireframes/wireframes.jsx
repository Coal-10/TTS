// wireframes.jsx — TTS algae tank scheduling wireframes (v2)
// Grounded in Coal-10/TTS schema: 5 tank types, routing rules, transfer states.

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "routing": "ortho",
  "tank": "cylinder"
}/*EDITMODE-END*/;

function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);

  return (
    <div>
      <DesignCanvas>
        <DCSection id="pre-prod"
          title="Pre-production · 20L + PBR"
          subtitle="17 × 20L seed tanks · 8 × PBR · pairs feed each PBR · 5 × 20L direct-feed A-4">
          <DCArtboard id="pp-pairs" label="A · Production pairs" width={1000} height={680}>
            <Frame title="Pre-prod — production pairs" sub="PRE-PROD / PAIRS">
              <PreProdPairs routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="pp-status" label="B · Status board" width={1000} height={680}>
            <Frame title="Pre-prod — status board" sub="PRE-PROD / STATUS">
              <PreProdStatusBoard routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="pp-lineage" label="C · Lineage flow" width={1000} height={680}>
            <Frame title="Pre-prod — lineage flow" sub="PRE-PROD / LINEAGE">
              <PreProdLineage routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
        </DCSection>

        <DCSection id="prod"
          title="Production · A → B → C · month snapshot"
          subtitle="4 × A → 4 × B → 12 × C · vertical lineage with planned events across the month">
          <DCArtboard id="pr-stack" label="A · Stage stack" width={1000} height={760}>
            <Frame title="Production — vertical stage stack" sub="PROD / STACK">
              <ProdMonthStack routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="pr-tree" label="B · Lineage tree + agenda" width={1100} height={680}>
            <Frame title="Production — lineage tree with month agenda" sub="PROD / TREE">
              <ProdMonthTree routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="pr-heatmap" label="C · Tank heatmap month" width={1100} height={680}>
            <Frame title="Production — tank heatmap month" sub="PROD / HEATMAP">
              <ProdMonthHeatmap routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
        </DCSection>

        <DCSection id="schedule"
          title="Schedule · transfer timeline"
          subtitle="primary working screen · transfers · cleaning · downtime · auto-scheduler proposals">
          <DCArtboard id="gantt" label="A · Classic Gantt" width={1200} height={760}>
            <Frame title="Schedule — donor Gantt" sub="SCHED / GANTT">
              <ScheduleGantt routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="pipelines" label="B · Pipeline-centric" width={1200} height={760}>
            <Frame title="Schedule — by pipeline route" sub="SCHED / PIPELINES">
              <SchedulePipelines routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="auto" label="C · Auto-scheduler" width={1200} height={760}>
            <Frame title="Schedule — auto-scheduler proposal" sub="SCHED / AUTO">
              <ScheduleAuto routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="swim" label="D · Lineage swimlanes" width={1200} height={760}>
            <Frame title="Schedule — type swimlanes" sub="SCHED / SWIM">
              <ScheduleSwimlanes routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
        </DCSection>
        <DCSection id="auto-review"
          title="Auto-scheduler · proposal review"
          subtitle="alternate paradigms for reviewing scheduler output — pick one (or compose them)">
          <DCArtboard id="auto-cards" label="A · Proposal cards" width={1100} height={760}>
            <Frame title="Auto-scheduler — proposal cards" sub="AUTO / CARDS">
              <AutoSchedulerCards />
            </Frame>
          </DCArtboard>
          <DCArtboard id="auto-lineage" label="B · Lineage overlay" width={1200} height={760}>
            <Frame title="Auto-scheduler — lineage overlay" sub="AUTO / LINEAGE">
              <AutoSchedulerLineage />
            </Frame>
          </DCArtboard>
          <DCArtboard id="auto-conflicts" label="C · Decision queue" width={1100} height={760}>
            <Frame title="Auto-scheduler — decision queue" sub="AUTO / CONFLICTS">
              <AutoSchedulerConflicts />
            </Frame>
          </DCArtboard>
        </DCSection>
      </DesignCanvas>

      <TweaksPanel>
        <TweakSection label="Pipe routing" />
        <TweakRadio
          label="Style"
          value={t.routing}
          options={['ortho', 'angled', 'curved']}
          onChange={(v) => setTweak('routing', v)}
        />
        <TweakSection label="Tank icon" />
        <TweakRadio
          label="Shape"
          value={t.tank}
          options={['cylinder', 'iso', 'abstract']}
          onChange={(v) => setTweak('tank', v)}
        />
        <div style={{
          fontFamily: '"Caveat", cursive', fontSize: 15, color: '#29261b',
          marginTop: 6, lineHeight: 1.25, opacity: 0.75, padding: '6px 0',
          borderTop: '1px dashed rgba(0,0,0,0.1)',
        }}>
          grounded in <span style={{ fontFamily: 'monospace', fontSize: 11 }}>Coal-10/TTS</span> — 5 tank types, 36 tanks, real routing
        </div>
      </TweaksPanel>
    </div>
  );
}

Object.assign(window, { App });
