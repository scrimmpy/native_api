import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Alert,
  TouchableOpacity,
  Dimensions
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import axios from 'axios';

// Типы данных для медицинской клиники
interface Patient {
  id: number;
  full_name: string;
  gender: string;
  age: number;
  residence: string;
  diagnosis_code: string;
  diagnosis_name: string;
  days_in_clinic: number;
  treatment_cost: number;
  cost_per_day?: number;
}

interface RevenueByDiagnosis {
  diagnosis_code: string;
  diagnosis_name: string;
  patient_count: number;
  total_days: number;
  total_revenue: number;
  avg_revenue_per_patient: number;
}

interface ApiResponse<T> {
  records?: T[];
  title?: string;
  count?: number;
  generated_at?: string;
  message?: string;
  success?: boolean;
}

// Базовый URL API медицинской клиники
const API_BASE_URL = 'http://192.168.110.38/'; // Измените на ваш адрес

// Функции для безопасного преобразования
const parseNumber = (value: string | number | undefined): number => {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'number') return value;
  const parsed = parseFloat(String(value));
  return isNaN(parsed) ? 0 : parsed;
};

const formatCurrency = (value: string | number | undefined): string => {
  return parseNumber(value).toFixed(2) + ' ₽';
};

const formatNumber = (value: string | number | undefined): string => {
  return parseNumber(value).toLocaleString('ru-RU');
};

const formatDate = (dateString: string): string => {
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString('ru-RU');
  } catch {
    return dateString;
  }
};

// Компонент карточки
const Card: React.FC<{ title: string; children: React.ReactNode; color?: string }> = ({
                                                                                        title,
                                                                                        children,
                                                                                        color = '#4CAF50'
                                                                                      }) => (
    <View style={[styles.card, { borderLeftColor: color }]}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
    </View>
);

// Компонент элемента списка
const ListItem: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <View style={styles.listItem}>
      <Text style={styles.listLabel}>{label}</Text>
      <Text style={styles.listValue}>{value}</Text>
    </View>
);

// Компонент статистики
const StatItem: React.FC<{ icon: string; label: string; value: string; color: string }> = ({
                                                                                             icon,
                                                                                             label,
                                                                                             value,
                                                                                             color
                                                                                           }) => (
    <View style={styles.statItem}>
      <Text style={[styles.statIcon, { color }]}>{icon}</Text>
      <View style={styles.statContent}>
        <Text style={styles.statLabel}>{label}</Text>
        <Text style={styles.statValue}>{value}</Text>
      </View>
    </View>
);

const App: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<string>('patients');
  const [data, setData] = useState<{
    patients?: Patient[];
    outOfTownPatients?: Patient[];
    revenueByDiagnosis?: RevenueByDiagnosis[];
  }>({});

  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<{
    totalPatients: number;
    totalRevenue: number;
    avgDaysInClinic: number;
    outOfTownCount: number;
  }>({
    totalPatients: 0,
    totalRevenue: 0,
    avgDaysInClinic: 0,
    outOfTownCount: 0
  });

  // Функция для загрузки данных по конкретному эндпоинту
  const fetchEndpoint = async <T,>(endpoint: string): Promise<T | null> => {
    try {
      console.log(`Загрузка ${endpoint}...`);
      const response = await axios.get<T>(`${API_BASE_URL}/${endpoint}.php`, {
        timeout: 10000,
      });
      console.log(`Данные загружены для ${endpoint}:`, response.data);
      return response.data;
    } catch (err: any) {
      console.error(`Ошибка загрузки ${endpoint}:`, err.message || err);
      setError(`Ошибка загрузки ${endpoint}: ${err.message || 'Неизвестная ошибка'}`);
      return null;
    }
  };

  // Загрузка данных для активной вкладки
  const loadTabData = async (tab: string): Promise<void> => {
    try {
      setError(null);
      let newData;

      switch (tab) {
        case 'patients':
          const patientsData = await fetchEndpoint<ApiResponse<Patient>>('patients/read');
          if (patientsData?.records) {
            setData(prev => ({ ...prev, patients: patientsData.records }));

            // Рассчитываем статистику
            const totalPatients = patientsData.records.length;
            const totalRevenue = patientsData.records.reduce((sum, p) => sum + parseNumber(p.treatment_cost), 0);
            const avgDaysInClinic = totalPatients > 0
                ? patientsData.records.reduce((sum, p) => sum + parseNumber(p.days_in_clinic), 0) / totalPatients
                : 0;
            const outOfTownCount = patientsData.records.filter(p => p.residence !== 'Москва').length;

            setStats({
              totalPatients,
              totalRevenue,
              avgDaysInClinic,
              outOfTownCount
            });
          }
          break;

        case 'out_of_town':
          const outOfTownData = await fetchEndpoint<ApiResponse<Patient>>('reports/out_of_town');
          if (outOfTownData?.records) {
            setData(prev => ({ ...prev, outOfTownPatients: outOfTownData.records }));
          }
          break;

        case 'revenue':
          const revenueData = await fetchEndpoint<ApiResponse<RevenueByDiagnosis>>('reports/revenue_by_diagnosis');
          if (revenueData?.records) {
            setData(prev => ({ ...prev, revenueByDiagnosis: revenueData.records }));
          }
          break;
      }

      setLoading(false);
    } catch (err: any) {
      const errorMessage = err.message || 'Ошибка при загрузке данных';
      setError(errorMessage);
      Alert.alert('Ошибка', errorMessage);
      setLoading(false);
    }
  };

  // Первоначальная загрузка
  useEffect(() => {
    loadTabData('patients');
  }, []);

  const onRefresh = (): void => {
    setRefreshing(true);
    loadTabData(activeTab).finally(() => setRefreshing(false));
  };

  const handleTabPress = (tab: string): void => {
    setActiveTab(tab);
    setLoading(true);
    loadTabData(tab);
  };

  // Рендер контента в зависимости от активной вкладки
  const renderContent = (): React.ReactNode => {
    if (loading) {
      return (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#4CAF50" />
            <Text style={styles.loadingText}>Загрузка данных...</Text>
          </View>
      );
    }

    switch (activeTab) {
      case 'patients':
        return renderPatients();
      case 'out_of_town':
        return renderOutOfTown();
      case 'revenue':
        return renderRevenue();
      default:
        return renderPatients();
    }
  };

  const renderPatients = (): React.ReactNode => {
    const { patients } = data;
    if (!patients || patients.length === 0) {
      return <Text style={styles.noData}>Нет данных о пациентах</Text>;
    }

    return (
        <ScrollView>
          {/* Статистика */}
          <Card title="📊 Общая статистика" color="#4CAF50">
            <View style={styles.statsGrid}>
              <StatItem
                  icon="👥"
                  label="Всего пациентов"
                  value={stats.totalPatients.toString()}
                  color="#2196F3"
              />
              <StatItem
                  icon="💰"
                  label="Общая выручка"
                  value={formatCurrency(stats.totalRevenue)}
                  color="#4CAF50"
              />
              <StatItem
                  icon="📅"
                  label="Среднее дней"
                  value={stats.avgDaysInClinic.toFixed(1)}
                  color="#FF9800"
              />
              <StatItem
                  icon="🌍"
                  label="Иногородние"
                  value={stats.outOfTownCount.toString()}
                  color="#9C27B0"
              />
            </View>
          </Card>

          {/* Список пациентов */}
          <Card title="👥 Список всех пациентов" color="#2196F3">
            {patients.slice(0, 20).map((patient, index) => (
                <View key={patient.id || index} style={styles.patientItem}>
                  <View style={styles.patientHeader}>
                    <Text style={styles.patientName}>{patient.full_name}</Text>
                    <View style={[
                      styles.genderBadge,
                      { backgroundColor: patient.gender === 'М' ? '#2196F3' : '#E91E63' }
                    ]}>
                      <Text style={styles.genderText}>{patient.gender}</Text>
                    </View>
                  </View>

                  <View style={styles.patientDetails}>
                    <Text style={styles.patientDetail}>Возраст: {patient.age} лет</Text>
                    <Text style={styles.patientDetail}>Город: {patient.residence}</Text>
                  </View>

                  <View style={styles.diagnosisRow}>
                    <Text style={styles.diagnosisCode}>{patient.diagnosis_code}</Text>
                    <Text style={styles.diagnosisName}>{patient.diagnosis_name}</Text>
                  </View>

                  <View style={styles.treatmentRow}>
                    <Text style={styles.treatmentDays}>{patient.days_in_clinic} дней</Text>
                    <Text style={styles.treatmentCost}>{formatCurrency(patient.treatment_cost)}</Text>
                  </View>
                </View>
            ))}

            {patients.length > 20 && (
                <Text style={styles.moreText}>
                  ... и еще {patients.length - 20} пациентов
                </Text>
            )}
          </Card>
        </ScrollView>
    );
  };

  const renderOutOfTown = (): React.ReactNode => {
    const { outOfTownPatients } = data;
    if (!outOfTownPatients || outOfTownPatients.length === 0) {
      return <Text style={styles.noData}>Нет данных об иногородних пациентах</Text>;
    }

    return (
        <ScrollView>
          <Card title="🌍 Иногородние пациенты" color="#FF9800">
            <ListItem
                label="Всего иногородних"
                value={outOfTownPatients.length.toString()}
            />
            <ListItem
                label="Города пациентов"
                value={[...new Set(outOfTownPatients.map(p => p.residence))].join(', ')}
            />

            <View style={styles.divider} />

            {outOfTownPatients.map((patient, index) => (
                <View key={patient.id || index} style={styles.outOfTownItem}>
                  <Text style={styles.outOfTownName}>{patient.full_name}</Text>
                  <View style={styles.outOfTownDetails}>
                    <Text style={styles.outOfTownCity}>{patient.residence}</Text>
                    <Text style={styles.outOfTownDiagnosis}>{patient.diagnosis_name}</Text>
                    <Text style={styles.outOfTownCost}>{formatCurrency(patient.treatment_cost)}</Text>
                  </View>
                </View>
            ))}
          </Card>
        </ScrollView>
    );
  };

  const renderRevenue = (): React.ReactNode => {
    const { revenueByDiagnosis } = data;
    if (!revenueByDiagnosis || revenueByDiagnosis.length === 0) {
      return <Text style={styles.noData}>Нет данных о выручке</Text>;
    }

    const totalRevenue = revenueByDiagnosis.reduce((sum, item) => sum + parseNumber(item.total_revenue), 0);
    const totalPatients = revenueByDiagnosis.reduce((sum, item) => sum + parseNumber(item.patient_count), 0);

    return (
        <ScrollView>
          <Card title="💰 Выручка по диагнозам" color="#9C27B0">
            <ListItem
                label="Общая выручка"
                value={formatCurrency(totalRevenue)}
            />
            <ListItem
                label="Всего пациентов"
                value={totalPatients.toString()}
            />

            <View style={styles.divider} />

            {revenueByDiagnosis.map((item, index) => (
                <View key={item.diagnosis_code || index} style={styles.revenueItem}>
                  <View style={styles.revenueHeader}>
                    <Text style={styles.revenueDiagnosisCode}>{item.diagnosis_code}</Text>
                    <Text style={styles.revenueDiagnosisName}>{item.diagnosis_name}</Text>
                  </View>

                  <View style={styles.revenueStats}>
                    <View style={styles.revenueStat}>
                      <Text style={styles.revenueStatLabel}>Пациентов:</Text>
                      <Text style={styles.revenueStatValue}>{formatNumber(item.patient_count)}</Text>
                    </View>
                    <View style={styles.revenueStat}>
                      <Text style={styles.revenueStatLabel}>Всего дней:</Text>
                      <Text style={styles.revenueStatValue}>{formatNumber(item.total_days)}</Text>
                    </View>
                    <View style={styles.revenueStat}>
                      <Text style={styles.revenueStatLabel}>Выручка:</Text>
                      <Text style={[styles.revenueStatValue, styles.revenueAmount]}>
                        {formatCurrency(item.total_revenue)}
                      </Text>
                    </View>
                    <View style={styles.revenueStat}>
                      <Text style={styles.revenueStatLabel}>Среднее:</Text>
                      <Text style={styles.revenueStatValue}>
                        {formatCurrency(item.avg_revenue_per_patient)}
                      </Text>
                    </View>
                  </View>

                  {/* Прогресс бар */}
                  <View style={styles.progressBarContainer}>
                    <View
                        style={[
                          styles.progressBar,
                          {
                            width: `${(parseNumber(item.total_revenue) / totalRevenue) * 100}%`,
                            backgroundColor: index % 2 === 0 ? '#4CAF50' : '#2196F3'
                          }
                        ]}
                    />
                  </View>
                </View>
            ))}
          </Card>
        </ScrollView>
    );
  };

  const tabs = [
    { key: 'patients', label: 'Пациенты', icon: '👥' },
    { key: 'out_of_town', label: 'Иногородние', icon: '🌍' },
    { key: 'revenue', label: 'Выручка', icon: '💰' },
  ];

  return (
      <View style={styles.container}>
        <StatusBar style="auto" />

        {/* Заголовок */}
        <View style={styles.header}>
          <Text style={styles.title}>🏥 Медицинская клиника</Text>
          <Text style={styles.subtitle}>Система учета пациентов и отчетов</Text>
        </View>

        {/* Навигационные вкладки */}
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tabContainer}
            contentContainerStyle={styles.tabContent}
        >
          {tabs.map(tab => (
              <TouchableOpacity
                  key={tab.key}
                  style={[
                    styles.tab,
                    activeTab === tab.key && styles.activeTab
                  ]}
                  onPress={() => handleTabPress(tab.key)}
              >
                <Text style={[
                  styles.tabIcon,
                  activeTab === tab.key && styles.activeTabText
                ]}>
                  {tab.icon}
                </Text>
                <Text style={[
                  styles.tabText,
                  activeTab === tab.key && styles.activeTabText
                ]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Контент */}
        <ScrollView
            style={styles.content}
            refreshControl={
              <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  colors={['#4CAF50']}
                  tintColor="#4CAF50"
              />
            }
        >
          {error ? (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>Ошибка: {error}</Text>
                <TouchableOpacity style={styles.retryButton} onPress={() => loadTabData(activeTab)}>
                  <Text style={styles.retryButtonText}>Повторить</Text>
                </TouchableOpacity>
              </View>
          ) : (
              renderContent()
          )}
        </ScrollView>
      </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    backgroundColor: '#ffffff',
    paddingTop: 50,
    paddingBottom: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginTop: 4,
  },
  tabContainer: {
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    maxHeight: 100,
    borderBottomColor: '#e0e0e0',
  },
  tabContent: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginHorizontal: 5,
    borderRadius: 25,
    backgroundColor: '#f5f5f5',
    minWidth: 100,
  },
  activeTab: {
    backgroundColor: '#4CAF50',
  },
  tabIcon: {
    fontSize: 18,
    marginRight: 6,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#666',
  },
  activeTabText: {
    color: '#ffffff',
  },
  content: {
    flex: 1,
    padding: 10,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  loadingText: {
    marginTop: 20,
    fontSize: 16,
    color: '#666',
  },
  card: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderLeftWidth: 4,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#333',
  },
  listItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  listLabel: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  listValue: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
    flex: 1,
    textAlign: 'right',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '48%',
    marginBottom: 15,
    padding: 10,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
  },
  statIcon: {
    fontSize: 24,
    marginRight: 10,
  },
  statContent: {
    flex: 1,
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 2,
  },
  statValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  patientItem: {
    padding: 12,
    marginBottom: 10,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  patientHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  patientName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
  },
  genderBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  genderText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  patientDetails: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 8,
  },
  patientDetail: {
    fontSize: 13,
    color: '#666',
    marginRight: 15,
  },
  diagnosisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  diagnosisCode: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#4CAF50',
    marginRight: 10,
  },
  diagnosisName: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  treatmentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  treatmentDays: {
    fontSize: 13,
    color: '#2196F3',
    fontWeight: '500',
  },
  treatmentCost: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  outOfTownItem: {
    padding: 10,
    marginBottom: 10,
    backgroundColor: '#f8f9fa',
    borderRadius: 6,
    borderLeftWidth: 3,
    borderLeftColor: '#FF9800',
  },
  outOfTownName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  outOfTownDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  outOfTownCity: {
    fontSize: 13,
    color: '#2196F3',
    fontWeight: '500',
  },
  outOfTownDiagnosis: {
    fontSize: 13,
    color: '#666',
  },
  outOfTownCost: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  revenueItem: {
    padding: 12,
    marginBottom: 15,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  revenueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  revenueDiagnosisCode: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#9C27B0',
    marginRight: 10,
    width: 60,
  },
  revenueDiagnosisName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    flex: 1,
  },
  revenueStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  revenueStat: {
    width: '48%',
    marginBottom: 8,
  },
  revenueStatLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 2,
  },
  revenueStatValue: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
  },
  revenueAmount: {
    color: '#4CAF50',
    fontWeight: 'bold',
  },
  progressBarContainer: {
    height: 6,
    backgroundColor: '#e0e0e0',
    borderRadius: 3,
    marginTop: 10,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    borderRadius: 3,
  },
  divider: {
    height: 1,
    backgroundColor: '#e0e0e0',
    marginVertical: 15,
  },
  moreText: {
    fontSize: 12,
    color: '#888',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 10,
  },
  noData: {
    textAlign: 'center',
    fontSize: 16,
    color: '#999',
    marginTop: 40,
    padding: 20,
  },
  errorContainer: {
    backgroundColor: '#ffebee',
    padding: 20,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 20,
  },
  errorText: {
    color: '#d32f2f',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 15,
  },
  retryButton: {
    backgroundColor: '#2196F3',
    paddingHorizontal: 25,
    paddingVertical: 10,
    borderRadius: 6,
  },
  retryButtonText: {
    color: 'white',
    fontWeight: '500',
    fontSize: 14,
  },
});

export default App;