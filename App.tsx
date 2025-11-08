import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import db from './db';

export default function App() {
  // Test kết nối SQLite
  console.log('SQLite database connected:', db);
  
  return (
    <View style={styles.container}>
      <Text>Todo Notes App</Text>
      <Text style={styles.subtitle}>SQLite Connected ✓</Text>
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
