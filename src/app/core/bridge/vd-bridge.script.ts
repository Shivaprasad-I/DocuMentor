/**
 * Lightweight runtime bridge injected into the sandboxed application iframe.
 * Handles:
 *  1. Dynamic CSS highlighting via <style id="vd-step-style"> and <style id="vd-error-style">
 *  2. Scroll-container detection + viewport visibility tracking
 *  3. Capture-phase click/submit tracking + full form field snapshot
 */
export const VD_BRIDGE_SCRIPT = String.raw`
(function () {
  if (window.__VD_BRIDGE_INSTALLED__) return;
  window.__VD_BRIDGE_INSTALLED__ = true;

  var activeSelector = null;
  var rafId = null;

  var baseCss = [
    '@keyframes vd-pulse {',
    '  0%, 100% { box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.35), 0 0 18px rgba(37, 99, 235, 0.45); }',
    '  50% { box-shadow: 0 0 0 8px rgba(37, 99, 235, 0.15), 0 0 26px rgba(37, 99, 235, 0.65); }',
    '}',
    '@keyframes vd-error-pulse {',
    '  0%, 100% { box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.35); }',
    '  50% { box-shadow: 0 0 0 6px rgba(220, 38, 38, 0.18); }',
    '}'
  ].join('\n');

  function ensureStyleTag(id, initialText) {
    var el = document.getElementById(id);
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      if (initialText) el.textContent = initialText;
      (document.head || document.documentElement).appendChild(el);
    }
    return el;
  }

  ensureStyleTag('vd-base-style', baseCss);
  var stepStyleEl = ensureStyleTag('vd-step-style', '');
  var errorStyleEl = ensureStyleTag('vd-error-style', '');

  function post(type, payload) {
    window.parent.postMessage({ type: type, payload: payload }, '*');
  }

  function toDto(rect) {
    if (!rect) return null;
    return {
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
      right: rect.right,
      bottom: rect.bottom
    };
  }

  function isElementVisible(el) {
    if (!el) return false;
    var style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
      return false;
    }
    var rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findScrollableAncestor(el) {
    var parent = el.parentElement;
    while (parent && parent !== document.body && parent !== document.documentElement) {
      var style = window.getComputedStyle(parent);
      var overflowY = style.overflowY;
      var overflowX = style.overflowX;
      var canScrollY = (overflowY === 'auto' || overflowY === 'scroll') && parent.scrollHeight > parent.clientHeight + 2;
      var canScrollX = (overflowX === 'auto' || overflowX === 'scroll') && parent.scrollWidth > parent.clientWidth + 2;
      if (canScrollY || canScrollX) {
        return parent;
      }
      parent = parent.parentElement;
    }
    return null;
  }

  function computeScrollInfo(el) {
    var rect = el.getBoundingClientRect();
    var scrollParent = findScrollableAncestor(el);

    if (scrollParent) {
      var cRect = scrollParent.getBoundingClientRect();
      if (rect.bottom > cRect.bottom - 4) {
        return { needsScroll: true, direction: 'down', containerRect: toDto(cRect) };
      }
      if (rect.top < cRect.top + 4) {
        return { needsScroll: true, direction: 'up', containerRect: toDto(cRect) };
      }
      if (rect.right > cRect.right - 4) {
        return { needsScroll: true, direction: 'right', containerRect: toDto(cRect) };
      }
      if (rect.left < cRect.left + 4) {
        return { needsScroll: true, direction: 'left', containerRect: toDto(cRect) };
      }
    }

    var vw = window.innerWidth;
    var vh = window.innerHeight;
    if (rect.bottom > vh - 4) {
      return {
        needsScroll: true,
        direction: 'down',
        containerRect: { top: 0, left: 0, width: vw, height: vh, right: vw, bottom: vh }
      };
    }
    if (rect.top < 4) {
      return {
        needsScroll: true,
        direction: 'up',
        containerRect: { top: 0, left: 0, width: vw, height: vh, right: vw, bottom: vh }
      };
    }

    return { needsScroll: false, direction: null, containerRect: null };
  }

  function applyStepHighlight(selector, color) {
    if (!selector) {
      stepStyleEl.textContent = '';
      return;
    }
    var accent = color || '#2563eb';
    stepStyleEl.textContent = [
      selector + ' {',
      '  outline: 3px solid ' + accent + ' !important;',
      '  outline-offset: 2px !important;',
      '  animation: vd-pulse 1.6s ease-in-out infinite !important;',
      '  position: relative;',
      '  z-index: 2;',
      '}'
    ].join('\n');
  }

  function applyErrorHighlight(selectors) {
    if (!selectors || !selectors.length) {
      errorStyleEl.textContent = '';
      return;
    }
    errorStyleEl.textContent = [
      selectors.join(', ') + ' {',
      '  outline: 3px solid #dc2626 !important;',
      '  outline-offset: 2px !important;',
      '  background-color: rgba(254, 226, 226, 0.35) !important;',
      '  animation: vd-error-pulse 1.4s ease-in-out infinite !important;',
      '}'
    ].join('\n');
  }

  function emitTargetRect() {
    if (!activeSelector) {
      post('VD_TARGET_RECT', {
        selector: '',
        found: false,
        visible: false,
        needsScroll: false,
        scrollDirection: null,
        targetRect: null,
        scrollContainerRect: null
      });
      return;
    }

    var el = null;
    try {
      el = document.querySelector(activeSelector);
    } catch (err) {
      el = null;
    }

    if (!el) {
      post('VD_TARGET_RECT', {
        selector: activeSelector,
        found: false,
        visible: false,
        needsScroll: false,
        scrollDirection: null,
        targetRect: null,
        scrollContainerRect: null
      });
      return;
    }

    var visible = isElementVisible(el);
    if (!visible) {
      post('VD_TARGET_RECT', {
        selector: activeSelector,
        found: true,
        visible: false,
        needsScroll: false,
        scrollDirection: null,
        targetRect: null,
        scrollContainerRect: null
      });
      return;
    }

    var scrollInfo = computeScrollInfo(el);
    post('VD_TARGET_RECT', {
      selector: activeSelector,
      found: true,
      visible: true,
      needsScroll: scrollInfo.needsScroll,
      scrollDirection: scrollInfo.direction,
      targetRect: toDto(el.getBoundingClientRect()),
      scrollContainerRect: scrollInfo.containerRect
    });
  }

  function scheduleRectUpdate() {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(function () {
      rafId = null;
      emitTargetRect();
    });
  }

  function buildElementSelector(el) {
    if (!el || !el.tagName) return '';
    var dataId = el.getAttribute('data-id');
    if (dataId) return '[data-id="' + dataId + '"]';
    if (el.id) return '#' + el.id;
    return el.tagName.toLowerCase();
  }

  function getDomChildIndex(el) {
    if (!el || !el.parentElement) return 1;
    var index = 1;
    var sib = el.previousElementSibling;
    while (sib) {
      index++;
      sib = sib.previousElementSibling;
    }
    return index;
  }

  function collectFormSnapshot() {
    var snapshot = {};
    var tableGroups = {};
    var appErrors = [];
    var fields = document.querySelectorAll('input, select, textarea');

    fields.forEach(function (field) {
      if (field.type === 'button' || field.type === 'submit' || field.type === 'reset') return;
      if (field.closest && field.closest('[data-table-group]')) return;

      var dataId = field.getAttribute('data-id');
      var name = field.getAttribute('name');
      var id = field.id;
      var key = dataId || name || id;
      if (!key) return;

      var selector = dataId ? '[data-id="' + dataId + '"]' : (id ? '#' + id : '[name="' + name + '"]');
      var value = field.type === 'checkbox' ? Boolean(field.checked) : String(field.value || '').trim();
      var validityMessage = '';

      if (typeof field.checkValidity === 'function' && !field.validity.valid) {
        validityMessage = field.validationMessage || 'Invalid field';
        appErrors.push({ field: key, message: validityMessage });
      }

      snapshot[key] = {
        key: key,
        selector: selector,
        value: value,
        validityMessage: validityMessage || undefined
      };
    });

    var groups = document.querySelectorAll('[data-table-group]');
    groups.forEach(function (group) {
      var groupName = group.getAttribute('data-table-group');
      if (!groupName) return;

      var rows = [];
      var rowEls = group.querySelectorAll('[data-row]');
      rowEls.forEach(function (rowEl) {
        var rowSnapshot = {};
        var nth = getDomChildIndex(rowEl);
        var rowPrefix = '[data-table-group="' + groupName + '"] [data-row]:nth-child(' + nth + ')';
        var rowFields = rowEl.querySelectorAll('input, select, textarea');

        rowFields.forEach(function (field) {
          if (field.type === 'button' || field.type === 'submit' || field.type === 'reset') return;
          var dataField = field.getAttribute('data-field');
          var dataId = field.getAttribute('data-id');
          var name = field.getAttribute('name');
          var key = dataField || dataId || name || field.id;
          if (!key) return;

          var cellAttr = dataField
            ? '[data-field="' + dataField + '"]'
            : (dataId ? '[data-id="' + dataId + '"]' : (name ? '[name="' + name + '"]' : '#' + field.id));
          var cellSelector = rowPrefix + ' ' + cellAttr;
          var value = field.type === 'checkbox' ? Boolean(field.checked) : String(field.value || '').trim();
          var validityMessage = '';

          if (typeof field.checkValidity === 'function' && !field.validity.valid) {
            validityMessage = field.validationMessage || 'Invalid field';
            appErrors.push({ field: cellSelector, message: validityMessage });
          }

          rowSnapshot[key] = {
            key: key,
            selector: cellSelector,
            value: value,
            validityMessage: validityMessage || undefined
          };
        });

        rows.push(rowSnapshot);
      });

      tableGroups[groupName] = rows;
    });

    if (window.VD && typeof window.VD.getValidationErrors === 'function') {
      try {
        var customErrors = window.VD.getValidationErrors() || [];
        customErrors.forEach(function (err) {
          if (err && err.field && err.message) {
            appErrors.push({ field: String(err.field), message: String(err.message) });
          }
        });
      } catch (e) {}
    }

    return { snapshot: snapshot, tableGroups: tableGroups, appErrors: appErrors };
  }

  function findInteractiveElement(target) {
    if (!target || !target.closest) return target;
    return target.closest('[data-id], button, a, [role="button"], input, select, textarea, label') || target;
  }

  function isFormControlElement(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName.toLowerCase();
    if (tag === 'select' || tag === 'textarea' || tag === 'option' || tag === 'label') {
      return true;
    }
    if (tag === 'input') {
      var type = (el.type || 'text').toLowerCase();
      return type !== 'button' && type !== 'submit' && type !== 'reset';
    }
    return false;
  }

  document.addEventListener('click', function (event) {
    var clicked = findInteractiveElement(event.target);
    if (!clicked) return;

    var matched = null;
    if (activeSelector && event.target && event.target.closest) {
      try {
        if (event.target.closest(activeSelector)) {
          matched = activeSelector;
        }
      } catch (e) {}
    }

    var formState = collectFormSnapshot();
    post('VD_USER_ACTION', {
      eventType: 'click',
      targetSelector: buildElementSelector(clicked),
      matchedTargetSelector: matched,
      targetDataId: clicked.getAttribute ? clicked.getAttribute('data-id') : null,
      targetClasses: clicked.classList ? Array.from(clicked.classList) : [],
      isFormControl: isFormControlElement(clicked),
      isFormInteraction: Boolean(clicked.closest && clicked.closest('form, [data-table-group]')),
      formSnapshot: formState.snapshot,
      tableGroups: formState.tableGroups,
      appErrors: formState.appErrors
    });

    // Re-measure on next frames in case the click opened a submenu or popup
    setTimeout(scheduleRectUpdate, 30);
    setTimeout(scheduleRectUpdate, 160);
  }, true);

  document.addEventListener('submit', function (event) {
    var formState = collectFormSnapshot();
    var target = event.target;
    var matched = null;
    if (activeSelector && target && target.matches) {
      try {
        if (target.matches(activeSelector)) matched = activeSelector;
      } catch (e) {}
    }

    post('VD_USER_ACTION', {
      eventType: 'submit',
      targetSelector: buildElementSelector(target),
      matchedTargetSelector: matched,
      targetDataId: target.getAttribute ? target.getAttribute('data-id') : null,
      targetClasses: target.classList ? Array.from(target.classList) : [],
      formSnapshot: formState.snapshot,
      tableGroups: formState.tableGroups,
      appErrors: formState.appErrors
    });
  }, true);

  document.addEventListener('scroll', scheduleRectUpdate, true);
  window.addEventListener('resize', scheduleRectUpdate);

  var mutationObserver = new MutationObserver(scheduleRectUpdate);
  mutationObserver.observe(document.body || document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'open']
  });

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || typeof data !== 'object') return;

    switch (data.type) {
      case 'VD_SET_TARGET':
        activeSelector = data.selector || null;
        applyStepHighlight(activeSelector, data.highlightColor);
        scheduleRectUpdate();
        break;
      case 'VD_HIGHLIGHT_ERRORS':
        applyErrorHighlight(data.selectors || []);
        break;
      case 'VD_CLEAR_ERRORS':
        applyErrorHighlight([]);
        break;
      case 'VD_SCROLL_TO_TARGET':
        if (data.selector) {
          try {
            var targetEl = document.querySelector(data.selector);
            if (targetEl) {
              targetEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
              setTimeout(scheduleRectUpdate, 250);
            }
          } catch (e) {}
        }
        break;
    }
  });

  post('VD_BRIDGE_READY', undefined);
})();
`;
