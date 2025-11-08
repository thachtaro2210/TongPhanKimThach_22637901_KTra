import { StatusBar } from 'expo-status-bar';
import { 
  StyleSheet, 
  Text, 
  View, 
  FlatList, 
  SafeAreaView, 
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  RefreshControl
} from 'react-native';
import { useEffect, useState, useMemo, useCallback } from 'react';
import db, { initDatabase } from './db';

// Interface cho Todo
interface Todo {
  id: number;
  title: string;
  done: number;
  created_at: number;
}

export default function App() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingTodo, setEditingTodo] = useState<Todo | null>(null);
  const [editTodoTitle, setEditTodoTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  
  // Khởi tạo database
  useEffect(() => {
    initDatabase();
    loadTodos();
  }, []);
  
  // Hàm load danh sách todos từ SQLite
  const loadTodos = useCallback(() => {
    try {
      const allTodos = db.getAllSync<Todo>('SELECT * FROM todos ORDER BY created_at DESC');
      setTodos(allTodos);
      setIsLoading(false);
    } catch (error) {
      console.error('Error loading todos:', error);
      setIsLoading(false);
    }
  }, []);
  
  // Pull to refresh handler
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    loadTodos();
    setTimeout(() => setRefreshing(false), 500);
  }, [loadTodos]);
  
  // Hàm thêm mới todo
  const addTodo = () => {
    // Validate: title không rỗng
    if (!newTodoTitle.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập tiêu đề công việc!');
      return;
    }
    
    try {
      const now = Date.now();
      db.runSync(
        'INSERT INTO todos (title, done, created_at) VALUES (?, ?, ?)',
        [newTodoTitle.trim(), 0, now]
      );
      
      // Reset form và đóng modal
      setNewTodoTitle('');
      setModalVisible(false);
      
      // Refresh list
      loadTodos();
      
      Alert.alert('Thành công', 'Đã thêm công việc mới!');
    } catch (error) {
      console.error('Error adding todo:', error);
      Alert.alert('Lỗi', 'Không thể thêm công việc!');
    }
  };
  
  // Hàm toggle trạng thái hoàn thành
  const toggleTodo = (id: number, currentDone: number) => {
    try {
      const newDone = currentDone === 1 ? 0 : 1;
      db.runSync(
        'UPDATE todos SET done = ? WHERE id = ?',
        [newDone, id]
      );
      
      // Refresh list
      loadTodos();
    } catch (error) {
      console.error('Error toggling todo:', error);
      Alert.alert('Lỗi', 'Không thể cập nhật trạng thái!');
    }
  };
  
  // Hàm mở modal sửa todo
  const openEditModal = (todo: Todo) => {
    setEditingTodo(todo);
    setEditTodoTitle(todo.title);
    setEditModalVisible(true);
  };
  
  // Hàm sửa todo
  const editTodo = () => {
    // Validate: title không rỗng
    if (!editTodoTitle.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập tiêu đề công việc!');
      return;
    }
    
    if (!editingTodo) return;
    
    try {
      db.runSync(
        'UPDATE todos SET title = ? WHERE id = ?',
        [editTodoTitle.trim(), editingTodo.id]
      );
      
      // Reset form và đóng modal
      setEditTodoTitle('');
      setEditingTodo(null);
      setEditModalVisible(false);
      
      // Refresh list
      loadTodos();
      
      Alert.alert('Thành công', 'Đã cập nhật công việc!');
    } catch (error) {
      console.error('Error editing todo:', error);
      Alert.alert('Lỗi', 'Không thể cập nhật công việc!');
    }
  };
  
  // Hàm xóa todo với xác nhận
  const deleteTodo = useCallback((id: number, title: string) => {
    Alert.alert(
      'Xác nhận xóa',
      `Bạn có chắc muốn xóa "${title}"?`,
      [
        {
          text: 'Hủy',
          style: 'cancel',
        },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            try {
              db.runSync('DELETE FROM todos WHERE id = ?', [id]);
              loadTodos();
              Alert.alert('Thành công', 'Đã xóa công việc!');
            } catch (error) {
              console.error('Error deleting todo:', error);
              Alert.alert('Lỗi', 'Không thể xóa công việc!');
            }
          },
        },
      ]
    );
  }, []);
  
  // Lọc todos theo search query với useMemo
  const filteredTodos = useMemo(() => {
    if (!searchQuery.trim()) {
      return todos;
    }
    
    return todos.filter(todo =>
      todo.title.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [todos, searchQuery]);
  
  // Hàm đồng bộ từ API
  const syncFromAPI = useCallback(async () => {
    setIsSyncing(true);
    
    try {
      const response = await fetch('https://jsonplaceholder.typicode.com/todos');
      
      if (!response.ok) {
        throw new Error('Không thể kết nối đến API');
      }
      
      const apiTodos = await response.json();
      
      // Lấy danh sách title hiện có để check trùng
      const existingTodos = db.getAllSync<Todo>('SELECT * FROM todos');
      const existingTitles = new Set(existingTodos.map(t => t.title.toLowerCase().trim()));
      
      let importedCount = 0;
      const now = Date.now();
      
      // Import 10 todos đầu tiên từ API (để không quá nhiều)
      const todosToImport = apiTodos.slice(0, 10);
      
      for (const apiTodo of todosToImport) {
        const title = apiTodo.title.trim();
        const titleLower = title.toLowerCase();
        
        // Bỏ qua nếu title đã tồn tại
        if (existingTitles.has(titleLower)) {
          continue;
        }
        
        // Map completed từ API sang done (true -> 1, false -> 0)
        const done = apiTodo.completed ? 1 : 0;
        
        try {
          db.runSync(
            'INSERT INTO todos (title, done, created_at) VALUES (?, ?, ?)',
            [title, done, now]
          );
          importedCount++;
          existingTitles.add(titleLower); // Thêm vào set để tránh trùng trong batch
        } catch (error) {
          console.error('Error inserting todo:', error);
        }
      }
      
      // Refresh list
      loadTodos();
      
      setIsSyncing(false);
      Alert.alert(
        'Đồng bộ thành công',
        `Đã import ${importedCount} công việc mới từ API!`
      );
    } catch (error) {
      console.error('Error syncing from API:', error);
      setIsSyncing(false);
      Alert.alert(
        'Lỗi đồng bộ',
        'Không thể kết nối đến API. Vui lòng kiểm tra kết nối mạng và thử lại.'
      );
    }
  }, []);
  
  // Render từng item trong danh sách
  const renderTodoItem = ({ item }: { item: Todo }) => (
    <TouchableOpacity 
      style={styles.todoItem}
      onPress={() => toggleTodo(item.id, item.done)}
      onLongPress={() => openEditModal(item)}
      activeOpacity={0.7}
    >
      <View style={styles.todoContent}>
        <View style={[styles.checkbox, item.done ? styles.checkboxChecked : null]}>
          {item.done ? <Text style={styles.checkmark}>✓</Text> : null}
        </View>
        <View style={styles.todoTextContainer}>
          <Text style={[styles.todoTitle, item.done ? styles.todoDone : null]}>
            {item.title}
          </Text>
          <Text style={styles.todoStatus}>
            {item.done ? 'Hoàn thành' : 'Chưa xong'}
          </Text>
        </View>
        <View style={styles.actionButtons}>
          <TouchableOpacity 
            style={styles.editButton}
            onPress={() => openEditModal(item)}
          >
            <Text style={styles.editButtonText}>✏️</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.deleteButton}
            onPress={() => deleteTodo(item.id, item.title)}
          >
            <Text style={styles.deleteButtonText}>🗑️</Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
  
  // Empty state component
  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>📝</Text>
      <Text style={styles.emptyTitle}>Chưa có việc nào</Text>
      <Text style={styles.emptySubtitle}>Nhấn nút + để thêm công việc mới</Text>
    </View>
  );
  
  if (isLoading) {
    return (
      <View style={styles.container}>
        <Text>Loading...</Text>
      </View>
    );
  }
  
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="auto" />
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Todo Notes</Text>
          <Text style={styles.headerSubtitle}>
            {filteredTodos.length}{searchQuery ? `/${todos.length}` : ''} công việc
          </Text>
        </View>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => setModalVisible(true)}
        >
          <Text style={styles.addButtonText}>+</Text>
        </TouchableOpacity>
      </View>
      
      {/* Search Bar & Sync Button */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="🔍 Tìm kiếm công việc..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity 
            style={styles.clearButton}
            onPress={() => setSearchQuery('')}
          >
            <Text style={styles.clearButtonText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>
      
      {/* Sync Button */}
      <View style={styles.syncContainer}>
        <TouchableOpacity 
          style={[styles.syncButton, isSyncing && styles.syncButtonDisabled]}
          onPress={syncFromAPI}
          disabled={isSyncing}
        >
          <Text style={styles.syncButtonText}>
            {isSyncing ? '⏳ Đang đồng bộ...' : '🔄 Đồng bộ từ API'}
          </Text>
        </TouchableOpacity>
      </View>
      
      <FlatList
        data={filteredTodos}
        renderItem={renderTodoItem}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={filteredTodos.length === 0 ? styles.emptyList : styles.list}
        ListEmptyComponent={renderEmptyState}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#2196F3']}
            tintColor="#2196F3"
            title="Đang tải..."
            titleColor="#666"
          />
        }
      />
      
      {/* Modal thêm mới */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Thêm công việc mới</Text>
            
            <TextInput
              style={styles.input}
              placeholder="Nhập tiêu đề công việc..."
              value={newTodoTitle}
              onChangeText={setNewTodoTitle}
              autoFocus
            />
            
            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.button, styles.buttonCancel]}
                onPress={() => {
                  setNewTodoTitle('');
                  setModalVisible(false);
                }}
              >
                <Text style={styles.buttonCancelText}>Hủy</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.button, styles.buttonAdd]}
                onPress={addTodo}
              >
                <Text style={styles.buttonAddText}>Thêm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      
      {/* Modal sửa */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={editModalVisible}
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Sửa công việc</Text>
            
            <TextInput
              style={styles.input}
              placeholder="Nhập tiêu đề công việc..."
              value={editTodoTitle}
              onChangeText={setEditTodoTitle}
              autoFocus
            />
            
            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.button, styles.buttonCancel]}
                onPress={() => {
                  setEditTodoTitle('');
                  setEditingTodo(null);
                  setEditModalVisible(false);
                }}
              >
                <Text style={styles.buttonCancelText}>Hủy</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.button, styles.buttonAdd]}
                onPress={editTodo}
              >
                <Text style={styles.buttonAddText}>Lưu</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#fff',
    padding: 20,
    paddingTop: 50,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  searchContainer: {
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 16,
  },
  clearButton: {
    marginLeft: 8,
    padding: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearButtonText: {
    fontSize: 20,
    color: '#666',
  },
  syncContainer: {
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  syncButton: {
    backgroundColor: '#FF9800',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  syncButtonDisabled: {
    backgroundColor: '#ccc',
    opacity: 0.6,
  },
  syncButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  list: {
    padding: 16,
  },
  emptyList: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  todoItem: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  todoContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#ddd',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  checkboxChecked: {
    backgroundColor: '#4CAF50',
    borderColor: '#4CAF50',
  },
  checkmark: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  todoTextContainer: {
    flex: 1,
    marginRight: 8,
  },
  todoTitle: {
    fontSize: 16,
    color: '#333',
    marginBottom: 4,
  },
  todoDone: {
    textDecorationLine: 'line-through',
    color: '#999',
  },
  todoStatus: {
    fontSize: 12,
    color: '#666',
  },
  emptyContainer: {
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  addButton: {
    backgroundColor: '#2196F3',
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 30,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    width: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 20,
    textAlign: 'center',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  button: {
    flex: 1,
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonCancel: {
    backgroundColor: '#f5f5f5',
  },
  buttonCancelText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonAdd: {
    backgroundColor: '#4CAF50',
  },
  buttonAddText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  editButton: {
    padding: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  editButtonText: {
    fontSize: 20,
  },
  deleteButton: {
    padding: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButtonText: {
    fontSize: 20,
  },
});
