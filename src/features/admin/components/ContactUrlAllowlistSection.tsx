import { useEffect, useState, type FormEvent } from 'react';
import {
  Button,
  Input,
  Pagination,
  Panel,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeaderCell,
  TableRow,
  useConfirm,
} from '@design-system/index';
import { useMediaQuery } from '@shared/hooks/useMediaQuery';
import { normalizeAllowedHostInput } from '../lib/contactUrlSettings';

const DESKTOP_LIMIT = 15;
const MOBILE_LIMIT = 20;

interface ContactUrlAllowlistSectionProps {
  restrict: boolean;
  hosts: string[];
  onRestrictChange: (checked: boolean) => void;
  onHostsChange: (hosts: string[]) => void;
  disabled?: boolean;
}

export function ContactUrlAllowlistSection({
  restrict,
  hosts,
  onRestrictChange,
  onHostsChange,
  disabled = false,
}: ContactUrlAllowlistSectionProps) {
  const [hostInput, setHostInput] = useState('');
  const [page, setPage] = useState(1);
  const confirm = useConfirm();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const limit = isDesktop ? DESKTOP_LIMIT : MOBILE_LIMIT;
  const totalPages = Math.max(1, Math.ceil(hosts.length / limit));
  const safePage = Math.min(page, totalPages);
  const pageHosts = hosts.slice((safePage - 1) * limit, safePage * limit);
  const trimmedHostInput = hostInput.trim();
  const hostValidation = trimmedHostInput ? normalizeAllowedHostInput(hostInput) : null;
  const duplicateHost = hostValidation?.ok === true && hosts.includes(hostValidation.value);
  const hostError = !trimmedHostInput
    ? ''
    : hostValidation && !hostValidation.ok
      ? hostValidation.message
      : duplicateHost
        ? '同じ許可ホストが既に登録されています'
        : '';
  const canAdd =
    !disabled && trimmedHostInput !== '' && hostValidation?.ok === true && !duplicateHost;

  useEffect(() => {
    setPage(1);
  }, [isDesktop]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    if (!canAdd || !hostValidation || !hostValidation.ok) return;
    const next = [...hosts, hostValidation.value];
    onHostsChange(next);
    setHostInput('');
    setPage(Math.max(1, Math.ceil(next.length / limit)));
  };

  const handleDelete = async (host: string) => {
    const ok = await confirm({
      title: '許可ホスト削除',
      message: `${host} を許可リストから削除しますか？`,
      danger: true,
      confirmLabel: '削除',
    });
    if (!ok) return;
    onHostsChange(hosts.filter((value) => value !== host));
  };

  return (
    <section className="border-t-[0.5px] border-ds-border pt-6">
      <div className="space-y-4">
        <div>
          <h2 className="text-sm font-bold text-ds-text">連絡ツールURL</h2>
          <p className="mt-1 text-xs text-ds-text-muted">
            ONにすると、登録した許可ホストのURLだけをイベントに設定できます。OFFの場合は任意のHTTP(S)
            URLを設定できます。
          </p>
        </div>

        <Switch
          checked={restrict}
          onChange={onRestrictChange}
          disabled={disabled}
          label="許可リストで制限する"
          description="ONの場合は許可ホストを1件以上登録してください"
        />
        {restrict && hosts.length === 0 && (
          <p role="alert" className="text-xs text-ds-danger-text">
            許可リストを有効にする場合は1件以上登録してください
          </p>
        )}

        <form onSubmit={handleAdd} className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              type="text"
              value={hostInput}
              onChange={(event) => setHostInput(event.target.value)}
              placeholder="example.com または *.example.com"
              className="flex-1"
              disabled={disabled}
              aria-label="許可ホスト"
              aria-invalid={Boolean(hostError)}
            />
            <Button type="submit" variant="secondary" className="shrink-0" disabled={!canAdd}>
              許可ホストを追加
            </Button>
          </div>
          <p className="text-xs text-ds-text-muted">
            1件ずつ追加してください。先頭に *. を付けるとサブドメインも許可されます（例:
            *.example.com）。example.com は完全一致のみです。
          </p>
          {hostError && (
            <p role="alert" className="text-xs text-ds-danger-text">
              {hostError}
            </p>
          )}
        </form>

        {hosts.length === 0 ? (
          <div className="rounded-ds-lg border-[0.5px] border-ds-border bg-ds-surface p-8 text-center text-sm text-ds-text-muted">
            許可ホストが登録されていません
          </div>
        ) : (
          <>
            <p className="text-xs text-ds-text-muted">全 {hosts.length} 件</p>

            <div className="space-y-3 md:hidden">
              {pageHosts.map((host) => (
                <Panel key={host} className="p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 break-all font-medium text-ds-text">{host}</span>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={disabled}
                      onClick={() => handleDelete(host)}
                    >
                      削除
                    </Button>
                  </div>
                </Panel>
              ))}
            </div>

            <div className="hidden md:block">
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeaderCell>許可ホスト</TableHeaderCell>
                      <TableHeaderCell className="w-24" aria-label="操作" />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pageHosts.map((host) => (
                      <TableRow key={host}>
                        <TableCell className="break-all font-medium text-ds-text">{host}</TableCell>
                        <TableCell>
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={disabled}
                            onClick={() => handleDelete(host)}
                          >
                            削除
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </div>

            {hosts.length > limit && (
              <div className="flex justify-center pt-4">
                <Pagination
                  total={hosts.length}
                  page={safePage}
                  pageSize={limit}
                  onPageChange={setPage}
                  showPageNumbers
                />
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
