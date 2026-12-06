import React, { useState, useEffect } from 'react';
const DEFAULT_SETTINGS = {
  spotsCount: 3,
  minParkTime: 5,
  maxParkTime: 10,
  spotCreationCost: 100,
  spotMaintenanceCost: 20,
  parkingRate: 40,
  queueMaxLength: 5,
  queueMaxWait: 10,
  peakHoursEnabled: true,
  normalDuration: 60,
  peakDuration: 30,
  normalArrivalInterval: 3,
  peakArrivalInterval: 1,
  simulationTime: 300,
};

const createInitialState = (settings) => ({
  spots: Array.from({ length: settings.spotsCount }, (_, i) => ({
    id: i + 1,
    isOccupied: false,
    timeLeft: 0,
    carId: null,
    totalParkTime: 0,
  })),
  queue: [],
  nextCarId: 1,
  totalTime: 0,
  mode: 'normal',
  modeTimeLeft: settings.normalDuration,
  stats: {
    totalArrivals: 0,
    servedCars: 0,
    completedCars: 0,
    rejectedEntry: 0,
    leftAfterWait: 0,
    totalWaitTime: 0,
    queueServedCount: 0,
    maxQueueLength: 0,
    pendingRevenue: 0,
  },
  income: 0,
  creationCosts: settings.spotsCount * settings.spotCreationCost,
  maintenanceCosts: 0,
  isFinished: false,
});

function App() {
  const [screen, setScreen] = useState('parking');
  
  const [settings, setSettings] = useState(() => {
    const saved = localStorage.getItem('parkingSettings7');
    return saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
  });

  const [tempSettings, setTempSettings] = useState({ ...settings });

  const [state, setState] = useState(() => createInitialState(settings));
  
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    localStorage.setItem('parkingSettings7', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    let timer = null;
    if (isRunning && !state.isFinished) {
      timer = setInterval(() => {
        setState((prev) => {
          if (prev.totalTime >= settings.simulationTime) {
            setIsRunning(false);
            return { ...prev, isFinished: true };
          }
          return simulateTick(prev, settings);
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isRunning, state.isFinished, settings]);

  const simulateTick = (prev, settings) => {
    const state = JSON.parse(JSON.stringify(prev));
    state.totalTime += 1;

    if (settings.peakHoursEnabled) {
      state.modeTimeLeft -= 1;
      if (state.modeTimeLeft <= 0) {
        if (state.mode === 'normal') {
          state.mode = 'peak';
          state.modeTimeLeft = settings.peakDuration;
        } else {
          state.mode = 'normal';
          state.modeTimeLeft = settings.normalDuration;
        }
      }
    }

    state.spots.forEach((spot) => {
      if (spot.isOccupied) {
        spot.timeLeft -= 1;
        if (spot.timeLeft <= 0) {
          const cost = spot.totalParkTime * settings.parkingRate;
          state.income += cost;
          state.stats.completedCars += 1;
          spot.isOccupied = false;
          spot.timeLeft = 0;
          spot.carId = null;
          spot.totalParkTime = 0;
        }
      }
    });

    while (state.queue.length > 0) {
      const freeIdx = state.spots.findIndex((s) => !s.isOccupied);
      if (freeIdx === -1) break;

      const car = state.queue.shift();
      const waited = settings.queueMaxWait - car.waitTimeLeft;
      state.stats.totalWaitTime += waited;
      state.stats.queueServedCount += 1;

      state.spots[freeIdx] = {
        ...state.spots[freeIdx],
        isOccupied: true,
        timeLeft: car.parkDuration,
        carId: car.id,
        totalParkTime: car.parkDuration,
      };
      state.stats.servedCars += 1;
    }

    state.queue = state.queue.filter((car) => {
      car.waitTimeLeft -= 1;
      if (car.waitTimeLeft <= 0) {
        state.stats.leftAfterWait += 1;
        return false;
      }
      return true;
    });

    if (state.queue.length > state.stats.maxQueueLength) {
      state.stats.maxQueueLength = state.queue.length;
    }

    let interval = settings.normalArrivalInterval;
    if (settings.peakHoursEnabled && state.mode === 'peak') {
      interval = settings.peakArrivalInterval;
    }

    const shouldArrive = state.totalTime === 1 || (state.totalTime - 1) % interval === 0;

    if (shouldArrive) {
      const carId = state.nextCarId++;
      state.stats.totalArrivals += 1;

      const parkDuration =
        Math.floor(Math.random() * (settings.maxParkTime - settings.minParkTime + 1)) +
        settings.minParkTime;

      const freeIdx = state.spots.findIndex((s) => !s.isOccupied);
      if (freeIdx !== -1) {
        state.spots[freeIdx] = {
          ...state.spots[freeIdx],
          isOccupied: true,
          timeLeft: parkDuration,
          carId: carId,
          totalParkTime: parkDuration,
        };
        state.stats.servedCars += 1;
      } else {
        if (state.queue.length < settings.queueMaxLength) {
          state.queue.push({
            id: carId,
            waitTimeLeft: settings.queueMaxWait,
            parkDuration: parkDuration,
          });
        } else {
          state.stats.rejectedEntry += 1;
        }
      }
    }

    let pending = 0;
    state.spots.forEach((spot) => {
      if (spot.isOccupied) {
        pending += spot.totalParkTime * settings.parkingRate;
      }
    });
    state.stats.pendingRevenue = pending;

    state.maintenanceCosts += state.spots.length * settings.spotMaintenanceCost;

    if (state.totalTime >= settings.simulationTime) {
      state.isFinished = true;
      setIsRunning(false);
    }

    return state;
  };

  const startSimulation = () => {
    if (tempSettings.minParkTime > tempSettings.maxParkTime) {
      alert('Минимальное время стоянки не должно превышать максимальное!');
      return;
    }
    if (tempSettings.spotsCount <= 0 || tempSettings.simulationTime <= 0) {
      alert('Количество мест и время моделирования должны быть положительными!');
      return;
    }
    setSettings(tempSettings);
    setState(createInitialState(tempSettings));
    setIsRunning(true);
    setScreen('parking');
  };

  const resetSimulation = () => {
    setIsRunning(false);
    setState(createInitialState(settings));
  };

  const handleTempChange = (field, value) => {
    setTempSettings((prev) => ({ ...prev, [field]: value }));
  };

  const resetSettingsToDefault = () => {
    setTempSettings({ ...DEFAULT_SETTINGS });
  };

  const totalExpenses = state.creationCosts + state.maintenanceCosts;
  const netProfit = state.income - totalExpenses;
  const totalCars = state.stats.servedCars + state.stats.rejectedEntry + state.stats.leftAfterWait;
  const utilization = state.totalTime === 0
    ? 0
    : ((state.spots.filter((s) => s.isOccupied).length / state.spots.length) * 100).toFixed(2);
  const avgWait = state.stats.queueServedCount > 0
    ? (state.stats.totalWaitTime / state.stats.queueServedCount).toFixed(2)
    : 0;

  return (
    <div style={{ padding: '20px', fontFamily: 'Arial, sans-serif' }}>
      <div style={{ marginBottom: '20px', borderBottom: '2px solid #ccc', paddingBottom: '10px' }}>
        <button onClick={() => setScreen('parking')} style={{ marginRight: '10px' }}>Парковка</button>
        <button onClick={() => { setScreen('settings'); setTempSettings({ ...settings }); }} style={{ marginRight: '10px' }}>Настройки</button>
        <button onClick={() => setScreen('results')}>Результаты</button>
      </div>

      {/* ЭКРАН ПАРКОВКИ */}
      {screen === 'parking' && (
        <div>
          <h2>Парковка (Время: {state.totalTime} сек.)</h2>

          <div style={{ display: 'flex', gap: '20px', marginBottom: '20px' }}>
            <button onClick={() => setIsRunning(!isRunning)} style={{ padding: '10px 20px', fontSize: '16px' }}>
              {isRunning ? 'Пауза' : 'Запустить'}
            </button>
            <button onClick={resetSimulation} style={{ padding: '10px 20px', fontSize: '16px' }}>
              Сброс
            </button>
            <div style={{ padding: '10px', background: '#f0f0f0', borderRadius: '5px' }}>
              <b>Режим:</b> {state.mode === 'peak' ? 'Час пик' : 'Обычный'} (осталось {state.modeTimeLeft} сек.)
            </div>
          </div>

          <div style={{ display: 'flex', gap: '40px', marginBottom: '20px' }}>
            <div>
              <h3>Статистика:</h3>
              <p>Всего приехало: <b>{state.stats.totalArrivals}</b></p>
              <p>Принято на парковку: <b>{state.stats.servedCars}</b></p>
              <p>Завершили стоянку: <b>{state.stats.completedCars}</b></p>
              <p>Отказы при въезде: <b>{state.stats.rejectedEntry}</b></p>
              <p>Уходы после ожидания: <b>{state.stats.leftAfterWait}</b></p>
              <p>Среднее ожидание: <b>{avgWait} сек.</b></p>
              <p>Макс. длина очереди: <b>{state.stats.maxQueueLength}</b></p>
            </div>
            <div>
              <h3>Финансы:</h3>
              <p>Доход: <b>{state.income} ₽</b></p>
              <p>Затраты (создание + содержание): <b>{totalExpenses} ₽</b></p>
              <p style={{ color: netProfit >= 0 ? 'green' : 'red' }}>
                Чистая прибыль: <b>{netProfit} ₽</b>
              </p>
              <p>Накопленная стоимость (на парковке): <b>{state.stats.pendingRevenue} ₽</b></p>
            </div>
          </div>

          <h3>Очередь ({state.queue.length}/{settings.queueMaxLength})</h3>
          {state.queue.length === 0 ? (
            <p>Очереди нет</p>
          ) : (
            <ul>
              {state.queue.map((car) => (
                <li key={car.id}>
                  Машина #{car.id} (ожидает: {car.waitTimeLeft} сек.)
                </li>
              ))}
            </ul>
          )}

          <h3>Парковочные места (Всего: {state.spots.length})</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            {state.spots.map((spot, index) => (
              <div
                key={spot.id}
                style={{
                  width: '120px',
                  height: '100px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: spot.isOccupied ? '#ffcccc' : '#ccffcc',
                  border: '1px solid #333',
                }}
              >
                <strong>Место {index + 1}</strong>
                <span>{spot.isOccupied ? 'Занято' : 'Свободно'}</span>
                {spot.isOccupied && <span>({spot.timeLeft} сек)</span>}
                {spot.isOccupied && <span>#{spot.carId}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {screen === 'settings' && (
        <div>
          <h2>Настройки</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', maxWidth: '700px' }}>
            <label>Количество мест:
              <input type="number" min="1" value={tempSettings.spotsCount} onChange={(e) => handleTempChange('spotsCount', parseInt(e.target.value) || 1)} />
            </label>

            <label>Мин. время стоянки (сек):
              <input type="number" min="1" value={tempSettings.minParkTime} onChange={(e) => handleTempChange('minParkTime', parseInt(e.target.value) || 1)} />
            </label>

            <label>Макс. время стоянки (сек):
              <input type="number" min="1" value={tempSettings.maxParkTime} onChange={(e) => handleTempChange('maxParkTime', parseInt(e.target.value) || 1)} />
            </label>

            <label>Стоимость создания места (руб):
              <input type="number" min="0" value={tempSettings.spotCreationCost} onChange={(e) => handleTempChange('spotCreationCost', parseFloat(e.target.value) || 0)} />
            </label>

            <label>Стоимость содержания (руб/сек):
              <input type="number" min="0" value={tempSettings.spotMaintenanceCost} onChange={(e) => handleTempChange('spotMaintenanceCost', parseFloat(e.target.value) || 0)} />
            </label>

            <label>Тариф за секунду стоянки (руб):
              <input type="number" min="0" value={tempSettings.parkingRate} onChange={(e) => handleTempChange('parkingRate', parseFloat(e.target.value) || 0)} />
            </label>

            <label>Макс. длина очереди:
              <input type="number" min="0" value={tempSettings.queueMaxLength} onChange={(e) => handleTempChange('queueMaxLength', parseInt(e.target.value) || 0)} />
            </label>

            <label>Макс. время ожидания (сек):
              <input type="number" min="1" value={tempSettings.queueMaxWait} onChange={(e) => handleTempChange('queueMaxWait', parseInt(e.target.value) || 1)} />
            </label>

            <label>Длительность обычного режима (сек):
              <input type="number" min="1" value={tempSettings.normalDuration} onChange={(e) => handleTempChange('normalDuration', parseInt(e.target.value) || 1)} />
            </label>

            <label>Длительность часа пик (сек):
              <input type="number" min="1" value={tempSettings.peakDuration} onChange={(e) => handleTempChange('peakDuration', parseInt(e.target.value) || 1)} />
            </label>

            <label>Интервал приезда (обычный, сек):
              <input type="number" min="1" value={tempSettings.normalArrivalInterval} onChange={(e) => handleTempChange('normalArrivalInterval', parseInt(e.target.value) || 1)} />
            </label>

            <label>Интервал приезда (пик, сек):
              <input type="number" min="1" value={tempSettings.peakArrivalInterval} onChange={(e) => handleTempChange('peakArrivalInterval', parseInt(e.target.value) || 1)} />
            </label>

            <label>Время моделирования (сек):
              <input type="number" min="1" value={tempSettings.simulationTime} onChange={(e) => handleTempChange('simulationTime', parseInt(e.target.value) || 1)} />
            </label>

            <label style={{ gridColumn: 'span 2' }}>
              <input type="checkbox" checked={tempSettings.peakHoursEnabled} onChange={(e) => handleTempChange('peakHoursEnabled', e.target.checked)} />
              Включить часы пик
            </label>
          </div>

          <div style={{ marginTop: '20px' }}>
            <button onClick={startSimulation} style={{ padding: '10px 20px', background: '#28a745', color: 'white', marginRight: '10px' }}>
              Применить и запустить
            </button>
            <button onClick={resetSettingsToDefault} style={{ padding: '10px 20px' }}>
              Сбросить к исходным
            </button>
          </div>
        </div>
      )}

      {screen === 'results' && (
        <div>
          <h2>Результаты моделирования</h2>
          <p><b>Общее время:</b> {state.totalTime} сек.</p>

          <h3>Финансовые показатели:</h3>
          <table border="1" style={{ borderCollapse: 'collapse', width: '100%', maxWidth: '600px' }}>
            <tbody>
              <tr><td>Доход (завершённые стоянки):</td><td>{state.income} ₽</td></tr>
              <tr><td>Накопленная стоимость (на парковке):</td><td>{state.stats.pendingRevenue} ₽ (не включено в доход)</td></tr>
              <tr><td>Затраты на создание:</td><td>{state.creationCosts} ₽</td></tr>
              <tr><td>Затраты на содержание:</td><td>{state.maintenanceCosts} ₽</td></tr>
              <tr><td><b>Общие затраты:</b></td><td><b>{totalExpenses} ₽</b></td></tr>
              <tr style={{ fontWeight: 'bold', background: '#e2e3e5' }}>
                <td>Прибыль (Доход − Затраты):</td>
                <td style={{ color: netProfit >= 0 ? 'green' : 'red' }}>{netProfit} ₽</td>
              </tr>
            </tbody>
          </table>

          <h3>Детальная статистика:</h3>
          <ul>
            <li>Всего приехало машин: {state.stats.totalArrivals}</li>
            <li>Принято на парковку: {state.stats.servedCars}</li>
            <li>Завершили стоянку: {state.stats.completedCars}</li>
            <li>Отказы при въезде (очередь полна): {state.stats.rejectedEntry}</li>
            <li>Уходы после ожидания (таймаут): {state.stats.leftAfterWait}</li>
            <li>Среднее время ожидания в очереди: {avgWait} сек.</li>
            <li>Максимальная фактическая длина очереди: {state.stats.maxQueueLength}</li>
            <li>Осталось в очереди на конец: {state.queue.length}</li>
            <li>Осталось на парковке на конец: {state.spots.filter((s) => s.isOccupied).length}</li>
            <li>Процент загруженности (текущий): {utilization}%</li>
          </ul>
        </div>
      )}
    </div>
  );
}

export default App;