// 업종 대분류 -> 중분류 -> 소분류 선택 연동
(function () {
  var dataEl = document.getElementById('cat-data');
  if (!dataEl) return;
  var cat = JSON.parse(dataEl.textContent);
  var large = document.getElementById('sel-large');
  var mid = document.getElementById('sel-mid');
  var sub = document.getElementById('sel-sub');

  function fill(select, items) {
    select.innerHTML = '';
    var first = document.createElement('option');
    first.value = '';
    first.textContent = '전체';
    select.appendChild(first);
    items.forEach(function (it) {
      var o = document.createElement('option');
      o.value = it.code;
      o.textContent = it.name + (it.analyzable ? ' *' : '');
      select.appendChild(o);
    });
  }
  large.addEventListener('change', function () {
    fill(mid, cat.mid.filter(function (x) { return x.large === large.value; }));
    fill(sub, []);
  });
  mid.addEventListener('change', function () {
    fill(sub, cat.sub.filter(function (x) { return x.mid === mid.value; }));
  });
})();

// 구 -> 행정동 선택 연동 (data-dong-for="구 select의 name")
(function () {
  var dataEl = document.getElementById('dong-data');
  if (!dataEl) return;
  var dongs = JSON.parse(dataEl.textContent);
  document.querySelectorAll('select[data-dong-for]').forEach(function (dong) {
    var gu = dong.form.elements[dong.getAttribute('data-dong-for')];
    function fill() {
      var keep = dong.value || dong.getAttribute('data-selected');
      dong.innerHTML = '';
      var first = document.createElement('option');
      first.value = '';
      first.textContent = '구 전체';
      dong.appendChild(first);
      (dongs[gu.value] || []).forEach(function (it) {
        var o = document.createElement('option');
        o.value = it.code;
        o.textContent = it.name;
        if (it.code === keep) o.selected = true;
        dong.appendChild(o);
      });
    }
    gu.addEventListener('change', function () { dong.removeAttribute('data-selected'); dong.value = ''; fill(); });
    fill();
  });
})();
