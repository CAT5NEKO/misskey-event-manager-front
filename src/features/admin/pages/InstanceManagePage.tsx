import { useEffect, useState, type FormEvent } from 'react';
import type { InstanceAllow, InstanceBlock, InstanceMode } from '@shared/types';
import {
  Badge,
  Button,
  Info,
  Input,
  PageHeader,
  Panel,
  Spinner,
  Switch,
  useAlert,
  useConfirm,
} from '@design-system/index';
import {
  addInstanceAllow,
  addInstanceBlock,
  deleteInstanceAllow,
  deleteInstanceBlock,
  fetchInstanceAllowlist,
  fetchInstanceBlocklist,
  fetchInstanceMode,
  updateInstanceMode,
} from '../lib/instanceApi';

function isProtectedInstance(inst: InstanceAllow | InstanceBlock): boolean {
  return 'protected' in inst && Boolean((inst as InstanceAllow).protected);
}

export function InstanceManagePage() {
  const [mode, setMode] = useState<InstanceMode>('allowlist');
  const [instances, setInstances] = useState<InstanceAllow[]>([]);
  const [blockedInstances, setBlockedInstances] = useState<InstanceBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [host, setHost] = useState('');
  const [description, setDescription] = useState('');
  const confirm = useConfirm();
  const alert = useAlert();

  const fetchData = async () => {
    try {
      const [allowData, blockData, modeData] = await Promise.all([
        fetchInstanceAllowlist(),
        fetchInstanceBlocklist(),
        fetchInstanceMode(),
      ]);
      setInstances(allowData);
      setBlockedInstances(blockData);
      setMode(modeData.mode);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const currentMode = mode === 'allowlist' ? 'allow' : 'deny';
  const currentList = mode === 'allowlist' ? instances : blockedInstances;
  const otherHosts =
    mode === 'allowlist'
      ? new Set(blockedInstances.map((item) => item.host))
      : new Set(instances.map((item) => item.host));

  const handleToggleMode = async (checked: boolean) => {
    const nextMode: InstanceMode = checked ? 'blocklist' : 'allowlist';
    const ok = await confirm({
      title: nextMode === 'blocklist' ? '拒否リスト方式へ切り替え' : '許可リスト方式へ切り替え',
      message:
        nextMode === 'blocklist'
          ? '拒否リストに登録していないすべてのインスタンスからログイン可能になります。よろしいですか？'
          : '許可リストに登録したインスタンスからのみログイン可能になります。許可リストにないインスタンスの既存ユーザーも利用できなくなります。',
      confirmLabel: '切り替える',
    });
    if (!ok) return;

    setSwitchingMode(true);
    try {
      const result = await updateInstanceMode(nextMode);
      setMode(result.mode);
      setHost('');
      setDescription('');
    } catch (err) {
      await alert({
        title: 'エラー',
        message: err instanceof Error ? err.message : '方式の切り替えに失敗しました',
        tone: 'danger',
      });
    } finally {
      setSwitchingMode(false);
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!host.trim() || loadFailed) return;

    try {
      if (mode === 'allowlist') {
        await addInstanceAllow(host.trim(), description.trim() || undefined);
      } else {
        await addInstanceBlock(host.trim(), description.trim() || undefined);
      }
      setHost('');
      setDescription('');
      await fetchData();
    } catch (err) {
      await alert({
        title: 'エラー',
        message: err instanceof Error ? err.message : '追加に失敗しました',
        tone: 'danger',
      });
    }
  };

  const handleDelete = async (id: string, hostName: string) => {
    const ok = await confirm({
      title: currentMode === 'allow' ? '許可インスタンス削除' : '拒否インスタンス削除',
      message: `${hostName} を${currentMode === 'allow' ? '許可リスト' : '拒否リスト'}から削除しますか？`,
      danger: true,
      confirmLabel: '削除',
    });
    if (!ok) return;

    try {
      if (mode === 'allowlist') {
        await deleteInstanceAllow(id);
      } else {
        await deleteInstanceBlock(id);
      }
      await fetchData();
    } catch (err) {
      await alert({
        title: 'エラー',
        message: err instanceof Error ? err.message : '削除に失敗しました',
        tone: 'danger',
      });
    }
  };

  return (
    <div>
      <PageHeader title="インスタンス管理" />

      <Panel className="mb-6 p-5 sm:p-6">
        <Switch
          id="instance-mode-blocklist"
          checked={mode === 'blocklist'}
          onChange={handleToggleMode}
          disabled={loading || loadFailed || switchingMode}
          label="拒否リスト方式"
          description={
            mode === 'blocklist'
              ? '拒否リストに登録したインスタンス以外からのログインを許可します。'
              : '現在は許可リスト方式です。許可リストに登録したインスタンスからのみログインできます。'
          }
        />
      </Panel>

      {loadFailed && (
        <div className="mb-4">
          <Info tone="danger">インスタンス設定の読み込みに失敗しました。</Info>
        </div>
      )}

      <Panel className="mb-6 p-4">
        <form onSubmit={handleAdd} className="flex flex-col gap-2 sm:flex-row">
          <Input
            type="text"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="インスタンスホスト名 (例: misskey.io)"
            required
            className="flex-1"
          />
          <Input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="説明（任意）"
            className="flex-1"
          />
          <Button type="submit" variant="primary" className="shrink-0" disabled={loadFailed}>
            {mode === 'allowlist' ? '許可リストに追加' : '拒否リストに追加'}
          </Button>
        </form>
      </Panel>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : currentList.length === 0 ? (
        <Panel className="p-8 text-center text-sm text-ds-text-muted">
          {mode === 'allowlist'
            ? '許可インスタンスの登録がありません'
            : '拒否インスタンスの登録がありません'}
        </Panel>
      ) : (
        <Panel className="overflow-hidden">
          <div className="divide-y-[0.5px] divide-ds-border">
            {currentList.map((inst) => (
              <div
                key={inst.id}
                className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-ds-surface-hover"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-ds-text break-all">{inst.host}</p>
                    {isProtectedInstance(inst) && <Badge tone="warning">保護</Badge>}
                    {otherHosts.has(inst.host) && (
                      <Badge tone="warning">
                        {mode === 'allowlist'
                          ? '拒否リストにも登録されています'
                          : '許可リストにも登録されています'}
                      </Badge>
                    )}
                  </div>
                  {inst.description && (
                    <p className="mt-0.5 text-xs text-ds-text-muted break-all">
                      {inst.description}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {!isProtectedInstance(inst) && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => handleDelete(inst.id, inst.host)}
                    >
                      削除
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
