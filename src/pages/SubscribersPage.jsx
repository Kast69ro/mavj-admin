import React, { useEffect, useRef, useState } from "react";
import {
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Users,
  Check,
} from "lucide-react";
import { fetchSubscribers } from "../features/subscribers/subscribers";
import { fetchOperators } from "../features/operators/operators";
import { OPERATOR_COLORS, operatorName } from "../utils/operatorColors";
import { useDispatch, useSelector } from "react-redux";
import { useStatuses } from "../utils/statusColor";
import { formatDate } from "../utils/utils";
import { useAccess } from "../utils/permissions";
import SubscriberDetailsModal from "../components/SubscriberDetailsModal";

const formatMsisdn = (msisdn) => {
  if (!msisdn || msisdn.length < 12) return msisdn;
  return `+${msisdn.slice(0, 3)} ${msisdn.slice(3, 5)} ${msisdn.slice(5, 8)} ${msisdn.slice(8)}`;
};

const StatusBadge = ({ status }) => {
  const { config } = useStatuses();
  const cfg = config[status] ?? {
    label: status,
    bg: "#f1f5f9",
    text: "#475569",
    dot: "#94a3b8",
  };
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
      style={{ backgroundColor: cfg.bg, color: cfg.text }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full"
        style={{ backgroundColor: cfg.dot }}
      />
      {cfg.label}
    </span>
  );
};

const OperatorBadge = ({ code, operatorsByCode }) => {
  const colors = OPERATOR_COLORS[code] ?? OPERATOR_COLORS.default;
  const label = operatorsByCode[code]?.name ?? operatorName(code);
  return (
    <span
      className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium text-white"
      style={{ backgroundColor: colors.bg }}
    >
      {label}
    </span>
  );
};

const FilterableHeader = ({ label, options, value, onChange }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // value — массив выбранных значений; пустой массив = без фильтра
  const isFiltered = value.length > 0;
  const toggle = (v) =>
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);

  return (
    <th className="px-4 py-3 relative select-none" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1 ${isFiltered ? "text-blue-600" : ""}`}
      >
        {label}
        <ChevronDown
          size={13}
          className={`transition-transform ${open ? "rotate-180" : ""}`}
        />
        {isFiltered && (
          <span className="min-w-[16px] h-4 px-1 rounded-full bg-blue-500 text-white text-[10px] leading-4 text-center">
            {value.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute z-10 top-full left-4 mt-1 w-48 bg-white border border-gray-200 rounded-lg shadow-lg py-1 normal-case font-normal text-gray-700">
          {options.map((opt) => {
            const checked = value.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggle(opt.value)}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-gray-50"
              >
                <span
                  className={`w-4 h-4 shrink-0 rounded border flex items-center justify-center ${
                    checked ? "bg-blue-600 border-blue-600" : "border-gray-300"
                  }`}
                >
                  {checked && <Check size={12} className="text-white" />}
                </span>
                {opt.color && (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: opt.color }}
                  />
                )}
                {opt.label}
              </button>
            );
          })}
          <div className="border-t border-gray-100 mt-1 pt-1">
            <button
              type="button"
              disabled={!isFiltered}
              onClick={() => onChange([])}
              className="w-full px-3 py-2 text-sm text-left text-gray-500 hover:bg-gray-50 disabled:text-gray-300 disabled:hover:bg-transparent"
            >
              Сбросить
            </button>
          </div>
        </div>
      )}
    </th>
  );
};

const SortableHeader = ({ label, sortKey, currentSort, currentDir, onSort }) => {
  const isActive = currentSort === sortKey;
  return (
    <th
      className="px-4 py-3 cursor-pointer select-none hover:text-gray-700"
      onClick={() => onSort(sortKey)}
    >
      <span className="flex items-center gap-1">
        {label}
        {isActive ? (
          currentDir === "asc" ? <ChevronUp size={13} /> : <ChevronDown size={13} />
        ) : (
          <ChevronsUpDown size={13} className="text-gray-300" />
        )}
      </span>
    </th>
  );
};

const SubscribersPage = () => {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [operatorFilter, setOperatorFilter] = useState([]);
  const [statusFilter, setStatusFilter] = useState([]);
  const [billedToday, setBilledToday] = useState(false);
  const [sortBy, setSortBy] = useState("created_at");
  const [sortDir, setSortDir] = useState("desc");
  const { config: statusConfig, options: statusOptions } = useStatuses();
  const [page, setPage] = useState(1);

  const handleSort = (key) => {
    if (sortBy === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
    setPage(1);
  };

  const [selected, setSelected] = useState(null);

  const [limit] = useState(20);
  const dispatch = useDispatch();

  const { subscribers, total, isLoading, error } = useSelector(
    (state) => state.subscribers,
  );
  const { info: operatorsInfo } = useSelector((state) => state.operators);
  const { isOperatorAllowed, singleOperator, singleOperatorName } = useAccess();
  const columnsCount = singleOperator ? 7 : 8;

  const operatorsByCode = (operatorsInfo ?? []).reduce((acc, op) => {
    acc[op.code] = op;
    return acc;
  }, {});

  const operatorOptions = (operatorsInfo ?? []).filter((op) => isOperatorAllowed(op.code)).map((op) => ({
    value: op.code,
    label: op.name,
    color: (OPERATOR_COLORS[op.code] ?? OPERATOR_COLORS.default).bg,
  }));

  const operatorsLoaded = operatorsInfo.length > 0;
  useEffect(() => {
    if (!operatorsLoaded) dispatch(fetchOperators());
  }, [dispatch, operatorsLoaded]);

  useEffect(() => {
    dispatch(
      fetchSubscribers({
        search,
        operator: operatorFilter.join(",") || undefined,
        status: statusFilter.join(",") || undefined,
        billedToday,
        sortBy,
        sortDir,
        page,
        limit,
      }),
    );
  }, [dispatch, search, operatorFilter, statusFilter, billedToday, sortBy, sortDir, page, limit]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [operatorFilter, statusFilter, billedToday]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">
            {singleOperatorName ? `Абоненты · ${singleOperatorName}` : "Абоненты"}
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Всего найдено:{" "}
            <span className="font-medium text-gray-700">{total}</span>
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="p-5 border-b border-gray-100">
          <div className="relative max-w-sm">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Поиск по номеру телефона"
              value={searchInput}
              onChange={(e) =>
                setSearchInput(e.target.value.replace(/\s+/g, ""))
              }
              className="w-full pl-10 pr-9 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            {searchInput && (
              <button
                onClick={() => setSearchInput("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X size={16} />
              </button>
            )}
          </div>
          <label className="flex items-center gap-2 mt-3 text-sm text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={billedToday}
              onChange={(e) => setBilledToday(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300"
            />
            Показать только списанных сегодня
          </label>
        </div>

        <div className="overflow-x-auto ">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                <th className="px-4 py-3">Номер</th>
                {!singleOperator && (
                  <FilterableHeader
                    label="Оператор"
                    options={operatorOptions}
                    value={operatorFilter}
                    onChange={setOperatorFilter}
                  />
                )}
                <th className="px-4 py-3">Сервис</th>
                <FilterableHeader
                  label="Статус"
                  options={statusOptions.filter((o) => o.value).map((o) => ({
                    ...o,
                    color: statusConfig[o.value]?.dot,
                  }))}
                  value={statusFilter}
                  onChange={setStatusFilter}
                />
                <th className="px-4 py-3">Язык</th>
                <SortableHeader label="Баллы" sortKey="points" currentSort={sortBy} currentDir={sortDir} onSort={handleSort} />
                <SortableHeader label="Подключён" sortKey="created_at" currentSort={sortBy} currentDir={sortDir} onSort={handleSort} />
                <SortableHeader label="Последнее списание" sortKey="last_billed_at" currentSort={sortBy} currentDir={sortDir} onSort={handleSort} />
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td
                    colSpan={columnsCount}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Загрузка...
                  </td>
                </tr>
              )}

              {!isLoading && error && (
                <tr>
                  <td
                    colSpan={columnsCount}
                    className="px-4 py-10 text-center text-red-500"
                  >
                    {error}
                  </td>
                </tr>
              )}

              {!isLoading && !error && subscribers.length === 0 && (
                <tr>
                  <td
                    colSpan={columnsCount}
                    className="px-4 py-12 text-center text-gray-400"
                  >
                    <Users size={28} className="mx-auto mb-2 opacity-40" />
                    Абоненты не найдены
                  </td>
                </tr>
              )}

              {!isLoading &&
                !error &&
                subscribers.map((sub) => (
                  <tr
                    key={sub.id}
                    onClick={() => setSelected(sub)}
                    className="border-b border-gray-100 hover:bg-gray-50 transition cursor-pointer"
                  >
                    <td className="px-4 py-3 font-medium text-gray-800">
                      {formatMsisdn(sub.msisdn)}
                    </td>
                    {!singleOperator && (
                      <td className="px-4 py-3">
                        <OperatorBadge
                          code={sub.operator}
                          operatorsByCode={operatorsByCode}
                        />
                      </td>
                    )}
                    <td className="px-4 py-3 text-gray-500">
                      {sub.service_id}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={sub.status} />
                    </td>
                    <td className="px-4 py-3 text-gray-500">{sub.language}</td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-1 bg-blue-50 text-blue-700 rounded-full text-xs font-semibold">
                        {sub.points ?? 0}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {formatDate(sub.created_at)}
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {formatDate(sub.last_billed_at)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {!isLoading && total > 0 && (
          <div className="flex items-center justify-between px-5 py-4 border-t border-gray-100">
            <p className="text-xs text-gray-500">
              Страница {page} из {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
      <SubscriberDetailsModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        msisdn={selected?.msisdn}
        operator={selected?.operator}
        subscribedAt={selected?.created_at}
      />
    </div>
  );
};

export default SubscribersPage;
