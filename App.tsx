import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { useEffect, useState } from 'react';
import db, { initDatabase } from './db';

export default function App() {
  const [isDbReady, setIsDbReady] = useState(false);
  
  useEffect(() => {
    // Khởi tạo database khi app start
    initDatabase();
    setIsDbReady(true);
  }, []);
  
  if (!isDbReady) {
    return (
      <View style={styles.container}>
        <Text>Loading...</Text>
      </View>
    );
  }
  
  return (
    <View style={styles.container}>
      <Text>Todo Notes App</Text>
      <Text style={styles.subtitle}>Database Ready ✓</Text>
      <Text style={styles.subtitle}>Table Created & Seeded ✓</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitle: {
    marginTop: 10,
    color: '#4CAF50',
    fontSize: 16,
  },
});
