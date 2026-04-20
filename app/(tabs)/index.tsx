import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  Alert,
  Platform,
  Linking,
} from 'react-native';
import { Camera, CameraType } from 'expo-camera';
import { CameraView } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '@/store/authStore';
import { apiService } from '@/services/api';
import { LogOut, User, Phone, Briefcase, Mail } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Employee } from '@/lib/types';


export default function ScanTab() {
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [scanned, setScanned] = useState(false);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [showDialog, setShowDialog] = useState(false);
  const [loading, setLoading] = useState(false);
  const user = useAuthStore((state) => state.user);
  const companies = useAuthStore((state) => state.companies);

  const logout = useAuthStore((state) => state.logout);
  const router = useRouter();

  const requestCameraPermission = async () => {
    const { status } = await Camera.requestCameraPermissionsAsync();
    setHasPermission(status === 'granted');
  };

  React.useEffect(() => {
    requestCameraPermission();
  }, []);

  const handleBarCodeScanned = async ({ data }: { data: string }) => {

    const employeeId = data.split(',').find((item) => item.startsWith('RegistrationID:'))?.replace('RegistrationID:', '') || '';
    console.log('Extracted Employee ID:', employeeId);
    if (scanned) return;

    setScanned(true);
    setLoading(true);



    try {
      const employees = await apiService.getEmployeeByBarcode(`GalaTicket_${employeeId}.png`);
      if (employees.length > 0) {
        const employeeData = employees.find(emp => emp.registrationId.toString() == employeeId || emp.childRegistrationId.toString() == employeeId);
        // console.log('Fetched Employee Data:', employeeData);

        if (!employeeData) {
          Alert.alert('Error', 'Visitor not found');
          setScanned(false);
          return;
        }

        let emp = employeeData;
        if (emp.childRegistrationId != 0 && emp.registrationId) {
          emp = {
            ...emp,
            firstName: employeeData.childFirstName,
            lastName: employeeData.childLastName,
            email: employeeData.childEmail,
            registrationId: employeeData.childRegistrationId,
          }
        }

        setEmployee(emp);
        setShowDialog(true);
      } else {
        Alert.alert('Error', 'Visitor not found');
        setScanned(false);
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to fetch employee data');
      setScanned(false);
    } finally {
      setLoading(false);
    }
  };

  const handleAttendance = async (type: 'IN' | 'OUT') => {
    if (!employee || !user) return;

    setLoading(true);
    try {
      const result = await apiService.createAttendanceEntry(
        {
          FirstName: employee.firstName,
          LastName: employee.lastName,
          RegistrationId: employee.registrationId,
          ChildRegistrationId: employee.childRegistrationId,
        },
        type,
      );
      console.log('Attendance result:', result);
      if (result.message) {
        Alert.alert(
          'Info',
          result.message
        );
      } else if (result) {
        Alert.alert(
          'Success',
          `${employee.firstName} ${employee.lastName} marked as ${type} successfully`
        );
      } else {
        Alert.alert(
          'Error',
          'Failed to mark visitor In'
        );
      }

      setShowDialog(false);
      setEmployee(null);
      setTimeout(() => setScanned(false), 2000);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to record attendance');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: () => {
          console.log('Logging out user');
          logout();
          router.replace("/(auth)" as any);
        },
      },
    ]);
  };

  if (hasPermission === null) {
    return (
      <View style={styles.container}>
        <Text>Requesting camera permission...</Text>
      </View>
    );
  }

  if (hasPermission === false) {
    return (
      <View style={styles.container}>
        <Text style={styles.permissionText}>
          Camera permission is required to scan QR codes
        </Text>
        <TouchableOpacity style={styles.button} onPress={requestCameraPermission}>
          <Text style={styles.buttonText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>IACF Events scanner</Text>
          <Text style={styles.headerSubtitle}>Scan Guest QR Code</Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
          <LogOut size={24} color="#0042BF" />
        </TouchableOpacity>
      </View>

      <View style={styles.cameraContainer}>
        {Platform.OS === 'web' ? (
          <View style={styles.webPlaceholder}>
            <Text style={styles.webText}>Camera not available on web</Text>
            <Text style={styles.webText}>Please use mobile device</Text>
          </View>
        ) : (
          <CameraView
            style={styles.camera}
            facing="back"
            onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
            barcodeScannerSettings={{
              barcodeTypes: ['qr'],
            }}
          />
        )}
        {scanned && (
          <View style={styles.overlay}>
            <Text style={styles.overlayText}>Processing...</Text>
          </View>
        )}
      </View>

      <View style={styles.infoContainer}>
        <Text style={styles.infoText}>
          {user ? `Logged in as: ${user.appUserName}` : 'Not logged in'}
        </Text>
        <Text style={styles.instructionText}>
          Position QR code within the camera frame
        </Text>
      </View>

      <Modal
        visible={showDialog}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowDialog(false);
          setScanned(false);
          setEmployee(null);
        }}>
        <View style={styles.modalOverlay}>
          <View style={styles.dialog}>
            {loading && (
              <View style={styles.loaderContainer}>
                <ActivityIndicator size="large" color="#0042BF" />
              </View>
            )}

            <Text style={styles.dialogTitle}>Employee Details</Text>

            {employee && (
              <View style={styles.employeeDetails}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>ID:</Text>
                  <Text style={styles.detailText}>{employee.registrationId}</Text>
                </View>
                <View style={styles.detailRow}>
                  <User size={20} color="#1E1E1E" />
                  <Text style={styles.detailText}>{employee.firstName + ' ' + employee.lastName}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Briefcase size={20} color="#1E1E1E" />
                  <Text style={styles.detailText}>{employee.organization}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Mail size={20} color="#1E1E1E" />
                  <Text style={styles.detailText}>{employee.email || 'N/A'}</Text>
                </View>

              </View>
            )}

            <View style={styles.buttonContainer}>
              <TouchableOpacity
                style={[styles.securityButton, styles.inButton]}
                onPress={() => handleAttendance('IN')}>
                <Text style={styles.buttonText}>IN</Text>
              </TouchableOpacity>
              {/* <TouchableOpacity
                style={[styles.securityButton, styles.outButton]}
                onPress={() => handleAttendance('OUT')}>
                <Text style={styles.buttonText}>OUT</Text>
              </TouchableOpacity> */}
            </View>

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => {
                setShowDialog(false);
                setScanned(false);
                setEmployee(null);
              }}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Text style={styles.footer}>
        Design & Developed By{' '}
        <Text
          onPress={() => Linking.openURL('https://scriptindia.in/')}>
          SCRIPT INDIA
        </Text>
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#D9D9D9',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0042BF',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#1E1E1E',
    marginTop: 4,
  },
  logoutButton: {
    padding: 8,
  },
  cameraContainer: {
    flex: 1,
    margin: 20,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  webPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
  },
  webText: {
    color: '#fff',
    fontSize: 16,
    marginVertical: 4,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlayText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  infoContainer: {
    padding: 20,
    alignItems: 'center',
  },
  infoText: {
    fontSize: 14,
    color: '#1E1E1E',
    fontWeight: '600',
    marginBottom: 8,
  },
  instructionText: {
    fontSize: 12,
    color: '#888',
    textAlign: 'center',
  },
  permissionText: {
    fontSize: 16,
    color: '#1E1E1E',
    textAlign: 'center',
    marginBottom: 20,
  },
  button: {
    width: '80%',
    height: 40,
    backgroundColor: '#0042BF',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 5,
  },
  buttonText: {
    color: '#F5F5F5',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialog: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    width: '100%',
    maxWidth: 400,
  },
  dialogTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E1E1E',
    marginBottom: 20,
    textAlign: 'center',
  },
  employeeDetails: {
    marginBottom: 20,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  detailLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E1E1E',
    marginRight: 8,
  },
  detailText: {
    fontSize: 16,
    color: '#1E1E1E',
    marginLeft: 12,
    flex: 1,
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 12,
  },
  securityButton: {
    width: '100%',
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 5,
  },
  inButton: {
    backgroundColor: '#28a745',
  },
  outButton: {
    backgroundColor: '#dc3545',
  },
  cancelButton: {
    width: '100%',
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#D9D9D9',
  },
  cancelButtonText: {
    color: '#1E1E1E',
    fontSize: 16,
    fontWeight: '600',
  },
  loaderContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.7)',
    zIndex: 10,
    borderRadius: 12,
  },

  footer: {
    marginTop: 40,
    fontSize: 16,
    color: '#1E1E1E',
    textAlign: 'center',
    fontWeight: '700',
    textDecorationLine: 'underline',
    textDecorationColor: '#1E1E1E',
  },
});
