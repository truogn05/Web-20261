/* ==========================================================================
   Assignment 7: Report Interactive Controls
   ========================================================================== */

(function () {
  'use strict';

  /* 1. Severity filter for Task 1 (Review issues) */
  const sevButtons = document.querySelectorAll('[data-sev-filter]');
  const issueItems = document.querySelectorAll('.issue-item[data-severity]');
  const issueCountEl = document.getElementById('issue-count');

  function applySeverityFilter(severity) {
    let visible = 0;
    issueItems.forEach(function (item) {
      const match = severity === 'all' || item.dataset.severity === severity;
      item.classList.toggle('is-hidden', !match);
      if (match) visible += 1;
    });

    sevButtons.forEach(function (btn) {
      const active = btn.dataset.sevFilter === severity;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    if (issueCountEl) {
      issueCountEl.textContent = 'Hiển thị ' + visible + ' / ' + issueItems.length + ' vấn đề';
    }
  }

  sevButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      applySeverityFilter(btn.dataset.sevFilter);
    });
  });

  /* 2. Group and HTTP method filter for Task 2.4 (Endpoint summary table) */
  const groupButtons = document.querySelectorAll('[data-group-filter]');
  const methodButtons = document.querySelectorAll('[data-method-filter]');
  const endpointRows = document.querySelectorAll('#endpoint-table tbody tr');
  const endpointCountEl = document.getElementById('endpoint-count');

  let activeGroup = 'all';
  let activeMethod = 'all';

  function applyEndpointFilters() {
    let visible = 0;
    endpointRows.forEach(function (row) {
      const matchGroup = activeGroup === 'all' || row.dataset.group === activeGroup;
      const matchMethod = activeMethod === 'all' || row.dataset.method === activeMethod;
      const show = matchGroup && matchMethod;
      row.classList.toggle('is-hidden', !show);
      if (show) visible += 1;
    });

    groupButtons.forEach(function (btn) {
      const active = btn.dataset.groupFilter === activeGroup;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    methodButtons.forEach(function (btn) {
      const active = btn.dataset.methodFilter === activeMethod;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    if (endpointCountEl) {
      endpointCountEl.textContent = 'Hiển thị ' + visible + ' / ' + endpointRows.length + ' endpoint';
    }
  }

  groupButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      activeGroup = btn.dataset.groupFilter;
      applyEndpointFilters();
    });
  });

  methodButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      activeMethod = btn.dataset.methodFilter;
      applyEndpointFilters();
    });
  });

  /* 3. Copy button for code blocks */
  const copyButtons = document.querySelectorAll('.copy-btn');
  copyButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const block = btn.closest('.code-block');
      const codeEl = block ? block.querySelector('pre code') : null;
      if (!codeEl) return;

      const text = codeEl.textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          btn.textContent = 'Đã chép';
          setTimeout(function () {
            btn.textContent = 'Sao chép';
          }, 1500);
        });
      }
    });
  });

  /* 4. Print button: reset filters so print output always includes all items */
  const printBtn = document.getElementById('btn-print');
  if (printBtn) {
    printBtn.addEventListener('click', function () {
      applySeverityFilter('all');
      activeGroup = 'all';
      activeMethod = 'all';
      applyEndpointFilters();
      window.print();
    });
  }

  /* Initialize counts */
  applySeverityFilter('all');
  applyEndpointFilters();
})();
