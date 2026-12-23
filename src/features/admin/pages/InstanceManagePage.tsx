import { useEffect, useState, type FormEvent } from 'react';
import type { InstanceAllow, InstanceBlock, InstanceMode, PaginatedInstances } from '@shared/types';
import { useMediaQuery } from '@shared/hooks/useMediaQuery';
import { useRemainingHeight } from '@shared/hooks/useRemainingHeight';
import {
  Badge,
  Button,
  Info,
  Input,
  PageHeader,
  Pagination,
  Panel,
  Spinner,
  Switch,
  useAlert,
  useConfirm,
} from '@design-system/index';
import { PaginationFooter } from '../components/PaginationFooter';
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

const MOBILE_LIMIT = 20;
const ROW_HEIGHT_ESTIMATE = 80;
const DEFAULT_AVAILABLE_HEIGHT = 480;

function isProtectedInstance(inst: InstanceAllow | InstanceBlock): boolean {
  return 'protected' in inst && Boolean((inst as InstanceAllow).protected);
}

function requestEntries(
  mode: InstanceMode,
  page: number,
  limit: number,
): Promise<PaginatedInstances<InstanceAllow | InstanceBlock>> {
  return mode === 'allowlist'
    ? fetchInstanceAllowlist(page, limit)
    : fetchInstanceBlocklist(page, limit);
}

export function InstanceManagePage() {
  const [mode, setMode] = useState<InstanceMode>('allowlist');
  const [entries, setEntries] = useState<(InstanceAllow | InstanceBlock)[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [host, setHost] = useState('');
  const [description, setDescription] = useState('');
  const confirm = useConfirm();
  const alert = useAlert();

  const isDesktop = useMediaQuery('(min-width: 768px)');
  const { ref: listScrollRef, maxHeight } = useRemainingHeight({
    enabled: isDesktop,
    offset: 80,
  });
  const desktopLimit = Math.max(
    3,
    Math.floor((maxHeight ?? DEFAULT_AVAILABLE_HEIGHT) / ROW_HEIGHT_ESTIMATE),
  );
  const limit = isDesktop ? desktopLimit : MOBILE_LIMIT;

  useEffect(() => {
    let active = true;
    fetchInstanceMode()
      .then((result) => {
        if (active) setMode(result.mode);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setPage(1);
  }, [limit]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    requestEntries(mode, page, limit)
      .then((result) => {
        if (!active) return;
        if (result.instances.length === 0 && page > 1 && result.total_count > 0) {
          setPage(Math.max(1, Math.ceil(result.total_count / limit)));
          return;
        }
        setEntries(result.instances || []);
        setTotal(result.total_count || 0);
        setLoadFailed(false);
      })
      .catch(() => {
        if (!active) return;
        setEntries([]);
        setTotal(0);
        setLoadFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, page, limit]);

  const refreshEntries = async (targetMode: InstanceMode, targetPage: number) => {
    try {
      const result = await requestEntries(targetMode, targetPage, limit);
      setEntries(result.instances || []);
      setTotal(result.total_count || 0);
      setLoadFailed(false);
    } catch {
      setEntries([]);
      setTotal(0);
      setLoadFailed(true);
    }
  };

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
      setPage(1);
      setHost('');
      setDescription('');
      if (page === 1) {
        await refreshEntries(result.mode, 1);
      }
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
      if (page !== 1) {
        setPage(1);
      } else {
        await refreshEntries(mode, 1);
      }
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
      title: mode === 'allowlist' ? '許可インスタンス削除' : '拒否インスタンス削除',
      message: `${hostName} を${mode === 'allowlist' ? '許可リスト' : '拒否リスト'}から削除しますか？`,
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
      if (entries.length === 1 && page > 1) {
        setPage(page - 1);
      } else {
        await refreshEntries(mode, page);
      }
    } catch (err) {
      await alert({
        title: 'エラー',
        message: err instanceof Error ? err.message : '削除に失敗しました',
        tone: 'danger',
      });
    }
  };

  return (
    <div className="pb-24 md:pb-0">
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

      <div ref={listScrollRef}>
        {!loading && total > 0 && <p className="mb-3 text-xs text-ds-text-muted">全 {total} 件</p>}
        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner size="lg" />
          </div>
        ) : entries.length === 0 ? (
          <Panel className="p-8 text-center text-sm text-ds-text-muted">
            {mode === 'allowlist'
              ? '許可インスタンスの登録がありません'
              : '拒否インスタンスの登録がありません'}
          </Panel>
        ) : (
          <>
            <div className="rounded-ds-lg border-[0.5px] border-ds-border bg-ds-surface">
              <div className="divide-y-[0.5px] divide-ds-border">
                {entries.map((inst) => (
                  <div
                    key={inst.id}
                    className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-ds-surface-hover"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-ds-text break-all">{inst.host}</p>
                        {isProtectedInstance(inst) && <Badge tone="warning">保護</Badge>}
                        {inst.also_in_other_list && (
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
            </div>

            {isDesktop && total > limit && (
              <div className="hidden md:flex justify-center pt-4">
                <Pagination
                  total={total}
                  page={page}
                  pageSize={limit}
                  onPageChange={setPage}
                  showPageNumbers
                />
              </div>
            )}

            {!isDesktop && total > MOBILE_LIMIT && (
              <PaginationFooter
                total={total}
                page={page}
                pageSize={MOBILE_LIMIT}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
